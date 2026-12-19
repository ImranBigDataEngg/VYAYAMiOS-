import XCTest
import Network
@testable import VYAYAM

/// Same contract as tests/tv_checks.py (Android), against the iOS receiver over real HTTP.
final class ReceiverTests: XCTestCase {
    private var receiver: TvReceiver!

    override func setUpWithError() throws {
        receiver = try TvReceiver(shownAddress: "127.0.0.1")
    }

    override func tearDown() {
        receiver.close()
    }

    private func get(_ url: String, method: String = "GET", headers: [String: String] = [:]) throws -> (Int, [AnyHashable: Any], Data) {
        var request = URLRequest(url: URL(string: url)!)
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        headers.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
        let done = expectation(description: url)
        var result: (Int, [AnyHashable: Any], Data) = (0, [:], Data())
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let http = response as? HTTPURLResponse
            result = (http?.statusCode ?? 0, http?.allHeaderFields ?? [:], data ?? Data())
            done.fulfill()
        }.resume()
        wait(for: [done], timeout: 10)
        return result
    }

    private func header(_ headers: [AnyHashable: Any], _ name: String) -> String? {
        headers.first { ($0.key as? String)?.lowercased() == name.lowercased() }?.value as? String
    }

    func testPairingFlow() throws {
        let (status, _, body) = try get(receiver.pairingAddress)
        XCTAssertEqual(status, 200)
        let html = String(decoding: body, as: UTF8.self)
        let match = html.range(of: #"var ticket = '([0-9a-f-]{36})'"#, options: .regularExpression)
        XCTAssertNotNil(match, "pairing page carries a ticket")
        let ticket = String(html[match!].dropFirst(14).dropLast(1))
        XCTAssertEqual(try get(receiver.pairingAddress + "pair/" + ticket).0, 202, "waiting for the phone")
        XCTAssertTrue(receiver.approve(ticket))
        let (paired, _, prefix) = try get(receiver.pairingAddress + "pair/" + ticket)
        XCTAssertEqual(paired, 200)
        XCTAssertEqual(String(decoding: prefix, as: UTF8.self), receiver.prefix)
        XCTAssertEqual(try get(receiver.pairingAddress + "pair/" + ticket).0, 410, "a ticket works once")
        XCTAssertFalse(receiver.approve("00000000-0000-0000-0000-000000000000"))
    }

    func testStateAndVideoRanges() throws {
        receiver.update(["guide": "goblet", "label": "Set 1 · Lower", "clock": "12", "playing": "true", "rate": "9"])
        let (_, _, stateData) = try get(receiver.address + "state")
        let state = try JSONSerialization.jsonObject(with: stateData) as! [String: Any]
        XCTAssertEqual(state["guide"] as? String, "goblet")
        XCTAssertEqual(state["label"] as? String, "Set 1 · Lower")
        XCTAssertEqual(state["rate"] as? Double, 4, "rate is clamped")
        receiver.update(["guide": "../secret", "rate": "1"])
        let unknown = try JSONSerialization.jsonObject(with: try get(receiver.address + "state").2) as! [String: Any]
        XCTAssertEqual(unknown["guide"] as? String, "")

        let (s1, h1, b1) = try get(receiver.address + "goblet.mp4", headers: ["Range": "bytes=0-1"])
        XCTAssertEqual(s1, 206); XCTAssertEqual(b1.count, 2)
        let size = Int(header(h1, "Content-Range")!.split(separator: "/").last!)!
        let (s2, h2, b2) = try get(receiver.address + "goblet.mp4", headers: ["Range": "bytes=-100"])
        XCTAssertEqual(s2, 206); XCTAssertEqual(b2.count, 100)
        XCTAssertEqual(header(h2, "Content-Range"), "bytes \(size - 100)-\(size - 1)/\(size)")
        XCTAssertEqual(try get(receiver.address + "goblet.mp4", headers: ["Range": "bytes=\(size)-"]).0, 416)
        let (s3, h3, _) = try get(receiver.address + "goblet.mp4", method: "HEAD")
        XCTAssertEqual(s3, 200); XCTAssertEqual(header(h3, "Content-Length"), String(size))
        let (s4, h4, b4) = try get(receiver.address + "goblet.webm", headers: ["Range": "bytes=0-3"])
        XCTAssertEqual(s4, 206); XCTAssertEqual(header(h4, "Content-Type"), "video/webm")
        XCTAssertEqual([UInt8](b4), [0x1a, 0x45, 0xdf, 0xa3])
    }

    func testIsolationAndHeaders() throws {
        let (status, headers, _) = try get(receiver.address)
        XCTAssertEqual(status, 200)
        XCTAssertNotNil(header(headers, "Content-Security-Policy"))
        XCTAssertEqual(header(headers, "X-Content-Type-Options"), "nosniff")
        for path in [receiver.address + "../qr/pair.html", receiver.address + "..%2Fqr%2Fpair.html",
                     receiver.pairingAddress + "tv/goblet.mp4", receiver.pairingAddress + "guides/goblet.webm",
                     receiver.address + "release.json", receiver.address + "nope.mp4"] {
            XCTAssertEqual(try get(path).0, 404, path)
        }
        XCTAssertEqual(try get(receiver.pairingAddress + "old0session00000/state").0, 410)
        XCTAssertEqual(try get(receiver.address, method: "POST").0, 405)
    }

    func testAppServerServesPagesAndBridgesTv() throws {
        let app = AppServer()
        let start = try app.start()
        let origin = "http://127.0.0.1:\(start.port!)"
        let (status, headers, body) = try get(start.absoluteString)
        XCTAssertEqual(status, 200)
        XCTAssertTrue(header(headers, "Content-Type")!.hasPrefix("text/html"))
        XCTAssertTrue(String(decoding: body, as: UTF8.self).contains("VYAYAM"))
        XCTAssertEqual(try get(origin + "/tv/goblet.mp4", headers: ["Range": "bytes=0-9"]).0, 206)
        XCTAssertEqual(try get(origin + "/../Info.plist").0, 404)
        app.tv = receiver
        XCTAssertEqual(try get(origin + "/tv-state?guide=squat&label=Squat&clock=5&playing=true&rate=1").0, 200)
        let state = try JSONSerialization.jsonObject(with: try get(receiver.address + "state").2) as! [String: Any]
        XCTAssertEqual(state["guide"] as? String, "squat")
        XCTAssertEqual(try get(origin + "/tv-pair?ticket=nope").0, 410)
    }

    func testLocalNetworkFilter() {
        func ep(_ host: String) -> NWEndpoint { .hostPort(host: NWEndpoint.Host(host), port: 1) }
        XCTAssertTrue(HTTPServer.allowed(ep("192.168.1.5"), scope: .localNetwork))
        XCTAssertTrue(HTTPServer.allowed(ep("10.0.0.2"), scope: .localNetwork))
        XCTAssertTrue(HTTPServer.allowed(ep("172.20.10.1"), scope: .localNetwork))  // iPhone hotspot
        XCTAssertFalse(HTTPServer.allowed(ep("100.64.12.3"), scope: .localNetwork))  // mobile carrier
        XCTAssertFalse(HTTPServer.allowed(ep("8.8.8.8"), scope: .localNetwork))
        XCTAssertTrue(HTTPServer.allowed(ep("127.0.0.1"), scope: .loopback))
        XCTAssertFalse(HTTPServer.allowed(ep("192.168.1.5"), scope: .loopback))
    }
}
