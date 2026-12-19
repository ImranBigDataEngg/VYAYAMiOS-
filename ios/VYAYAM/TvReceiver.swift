import Foundation
import Darwin

/// iOS port of TvReceiver.java: the receiver for TV, laptop and tablet browsers on the same network.
/// Only receiver pages, guide videos and the current timer are reachable, and only through this
/// session's secret path (or the two-minute QR pairing page). Behaviour matches Android exactly.
final class TvReceiver {
    static let preferredPort: UInt16 = 8642
    private static let pagePolicy = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; "
        + "img-src data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"

    let shownAddress: String
    let prefix = "/" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(16)) + "/"
    private let assets: AppAssets
    private let tvFiles: Set<String>
    private let guideFiles: Set<String>
    private let lock = NSLock()
    private var tickets: [(id: String, deadline: TimeInterval)] = []
    private var approved: Set<String> = []
    private var state = #"{"guide":"","label":"","clock":"","playing":false,"rate":1,"seq":0}"#
    private var seq = 0
    private var server: HTTPServer?

    init(assets: AppAssets = .shared, shownAddress: String) throws {
        self.assets = assets
        self.shownAddress = shownAddress
        tvFiles = assets.list("tv")
        guideFiles = assets.list("guides").filter { $0.hasSuffix(".webm") }
        server = try HTTPServer(scope: .localNetwork, preferredPort: Self.preferredPort, fallback: true) { [weak self] request in
            self?.route(request) ?? .notFound()
        }
    }

    var port: UInt16 { server?.port ?? 0 }
    private var origin: String { "http://\(shownAddress):\(port)" }
    var pairingAddress: String { origin + "/" }
    var address: String { origin + prefix }

    func close() {
        server?.stop()
        server = nil
    }

    /// Addresses another device can reach: Wi-Fi first, then the phone's own hotspot, then wired.
    /// Mobile data (pdp_ip), VPN (utun, ipsec) and loopback are skipped.
    static func candidateAddresses() -> [String] {
        var found: [(rank: Int, address: String)] = []
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0, let first = list else { return [] }
        defer { freeifaddrs(list) }
        for pointer in sequence(first: first, next: { $0.pointee.ifa_next }) {
            let entry = pointer.pointee
            guard let address = entry.ifa_addr, address.pointee.sa_family == UInt8(AF_INET),
                  (entry.ifa_flags & UInt32(IFF_UP)) != 0, (entry.ifa_flags & UInt32(IFF_LOOPBACK)) == 0 else { continue }
            let name = String(cString: entry.ifa_name)
            if name.hasPrefix("pdp_ip") || name.hasPrefix("utun") || name.hasPrefix("ipsec") || name.hasPrefix("llw")
                || name.hasPrefix("awdl") { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            guard getnameinfo(address, socklen_t(address.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0
            else { continue }
            let ip = String(cString: host)
            let b = ip.split(separator: ".").compactMap { Int($0) }
            guard b.count == 4, b[0] == 10 || (b[0] == 172 && (16...31).contains(b[1])) || (b[0] == 192 && b[1] == 168) else { continue }
            let rank = name == "en0" ? 0 : name.hasPrefix("bridge") ? 1 : name.hasPrefix("en") ? 2 : 3
            found.append((rank, ip))
        }
        return found.sorted { $0.rank < $1.rank }.map(\.address)
    }

    // MARK: Pairing tickets

    private func now() -> TimeInterval { ProcessInfo.processInfo.systemUptime }

    private func prune() {
        let t = now()
        tickets.removeAll { $0.deadline <= t }
        approved.formIntersection(tickets.map(\.id))
    }

    private func issueTicket() -> String {
        lock.lock(); defer { lock.unlock() }
        prune()
        if tickets.count >= 32 { approved.remove(tickets.removeFirst().id) }
        let ticket = UUID().uuidString.lowercased()
        tickets.append((ticket, now() + 120))
        return ticket
    }

    /// Called when the phone scans a TV's QR code.
    func approve(_ ticket: String?) -> Bool {
        lock.lock(); defer { lock.unlock() }
        prune()
        guard let ticket, tickets.contains(where: { $0.id == ticket }) else { return false }
        return approved.insert(ticket).inserted
    }

    private func ticketStatus(_ ticket: String) -> Int {
        lock.lock(); defer { lock.unlock() }
        prune()
        if approved.remove(ticket) != nil {
            tickets.removeAll { $0.id == ticket }
            return 200
        }
        return tickets.contains(where: { $0.id == ticket }) ? 202 : 410
    }

    /// The current guide and timer, published by pace.js through /tv-state.
    func update(_ query: [String: String]) {
        let guide = query["guide"] ?? ""
        let rate = Double(query["rate"] ?? "") ?? 1
        lock.lock(); defer { lock.unlock() }
        seq += 1
        let object: [String: Any] = [
            "guide": tvFiles.contains(guide + ".mp4") ? guide : "",
            "label": String((query["label"] ?? "").prefix(120)),
            "clock": String((query["clock"] ?? "").prefix(16)),
            "playing": query["playing"] == "true",
            "rate": rate.isNaN ? 1 : max(0.25, min(4, rate)),
            "seq": seq,
        ]
        if let data = try? JSONSerialization.data(withJSONObject: object), let text = String(data: data, encoding: .utf8) {
            state = text
        }
    }

    private func currentState() -> String {
        lock.lock(); defer { lock.unlock() }
        return state
    }

    // MARK: Routes

    private func page(_ body: Data) -> HTTPResponse {
        HTTPResponse(status: 200, contentType: "text/html; charset=utf-8",
                     headers: [("Content-Security-Policy", Self.pagePolicy)], body: body)
    }

    func route(_ request: HTTPRequest) -> HTTPResponse {
        let path = request.path
        if path == "/" || path == "/index.html" {
            guard let template = assets.data("qr/pair.html") else { return .notFound() }
            let html = String(decoding: template, as: UTF8.self).replacingOccurrences(of: "PAIR_TICKET", with: issueTicket())
            return page(Data(html.utf8))
        }
        if path == "/qr.js", let script = assets.data("qr/qrcode.js") {
            return .ok("application/javascript; charset=utf-8", script)
        }
        if path.hasPrefix("/pair/") {
            let status = ticketStatus(String(path.dropFirst(6)))
            return HTTPResponse(status: status, body: status == 200 ? Data(prefix.utf8) : Data())
        }
        if path == String(prefix.dropLast()) {
            return HTTPResponse(status: 301, headers: [("Location", prefix)], body: Data())
        }
        if path.hasPrefix(prefix) {
            var name = String(path.dropFirst(prefix.count))
            if name.isEmpty { name = "view.html" }
            if name == "state" { return .ok("application/json; charset=utf-8", Data(currentState().utf8)) }
            if name.hasSuffix(".mp4"), tvFiles.contains(name), let video = assets.data("tv/" + name) { return .ok("video/mp4", video) }
            if name.hasSuffix(".webm"), guideFiles.contains(name), let video = assets.data("guides/" + name) { return .ok("video/webm", video) }
            if name == "view.html", let html = assets.data("tv/view.html") { return page(html) }
            return .notFound()
        }
        if path.hasSuffix("/state") {
            // An old session's receiver page: the session ended, so it returns to pairing.
            return HTTPResponse(status: 410, body: Data())
        }
        return .notFound()
    }
}
