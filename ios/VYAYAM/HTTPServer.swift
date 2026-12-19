import Foundation
import Network

/// One parsed HTTP/1.1 request (GET or HEAD only reach handlers).
struct HTTPRequest {
    let method: String
    let path: String
    let query: [String: String]
    let headers: [String: String]   // lower-cased names
}

/// A response. Video bodies get byte-range handling automatically.
struct HTTPResponse {
    var status = 200
    var contentType = "text/plain; charset=utf-8"
    var headers: [(String, String)] = []
    var body = Data()

    static func notFound() -> HTTPResponse { HTTPResponse(status: 404, body: Data("Not found".utf8)) }
    static func ok(_ type: String, _ body: Data) -> HTTPResponse { HTTPResponse(status: 200, contentType: type, body: body) }
}

/// Small HTTP server on Network.framework. Used twice: on loopback for the app's own
/// pages (a secure context, so the camera works), and on the local network for TV browsers.
final class HTTPServer {
    enum Scope { case loopback, localNetwork }

    private(set) var port: UInt16 = 0
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "vyayam.http", qos: .userInitiated, attributes: .concurrent)
    private let scope: Scope
    private let handler: (HTTPRequest) -> HTTPResponse
    private static let security: [(String, String)] = [
        ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"), ("X-Frame-Options", "DENY"),
    ]

    /// Binds `preferredPort`; if `fallback` is true and it is taken, any free port is used.
    init(scope: Scope, preferredPort: UInt16, fallback: Bool, handler: @escaping (HTTPRequest) -> HTTPResponse) throws {
        self.scope = scope
        self.handler = handler
        if let bound = try? start(on: preferredPort) {
            port = bound
        } else if fallback {
            port = try start(on: 0)
        } else {
            throw POSIXError(.EADDRINUSE)
        }
    }

    private func start(on requested: UInt16) throws -> UInt16 {
        let parameters = NWParameters.tcp
        parameters.allowLocalEndpointReuse = true
        let port = NWEndpoint.Port(rawValue: requested) ?? .any
        if scope == .loopback {
            parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: port)
        }
        let listener = scope == .loopback ? try NWListener(using: parameters) : try NWListener(using: parameters, on: port)
        let ready = DispatchSemaphore(value: 0)
        var failure: Error?
        listener.stateUpdateHandler = { state in
            switch state {
            case .ready: ready.signal()
            case .failed(let error): failure = error; ready.signal()
            case .waiting(let error): failure = error; ready.signal()
            default: break
            }
        }
        listener.newConnectionHandler = { [weak self] connection in self?.accept(connection) }
        listener.start(queue: queue)
        if ready.wait(timeout: .now() + 3) == .timedOut { listener.cancel(); throw POSIXError(.ETIMEDOUT) }
        if let failure { listener.cancel(); throw failure }
        guard let bound = listener.port?.rawValue, bound != 0 else { listener.cancel(); throw POSIXError(.EADDRNOTAVAIL) }
        listener.stateUpdateHandler = nil
        self.listener = listener
        return bound
    }

    func stop() {
        listener?.cancel()
        listener = nil
    }

    deinit { stop() }

    // MARK: Connections

    private func accept(_ connection: NWConnection) {
        connection.stateUpdateHandler = { [weak self] state in
            guard let self else { connection.cancel(); return }
            switch state {
            case .ready:
                guard Self.allowed(connection.currentPath?.localEndpoint, scope: self.scope) else { connection.cancel(); return }
                self.read(connection, Data())
            case .failed, .waiting:
                connection.cancel()
            default:
                break
            }
        }
        connection.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 10) { connection.cancel() }  // slow or idle client
    }

    /// The TV server answers only on local-network addresses, never on mobile data.
    static func allowed(_ local: NWEndpoint?, scope: Scope) -> Bool {
        guard case .hostPort(let host, _)? = local else { return false }
        switch host {
        case .ipv4(let address):
            let b = [UInt8](address.rawValue)
            guard b.count == 4 else { return false }
            if b[0] == 127 { return true }
            if scope == .loopback { return false }
            return b[0] == 10 || (b[0] == 172 && (16...31).contains(b[1])) || (b[0] == 192 && b[1] == 168)
                || (b[0] == 169 && b[1] == 254)
        case .ipv6(let address):
            if address == .loopback { return true }
            if scope == .loopback { return false }
            let b = [UInt8](address.rawValue)
            return b.count == 16 && ((b[0] == 0xfe && (b[1] & 0xc0) == 0x80) || (b[0] & 0xfe) == 0xfc)
        default:
            return false
        }
    }

    private func read(_ connection: NWConnection, _ buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] data, _, complete, error in
            guard let self else { connection.cancel(); return }
            var buffer = buffer
            if let data { buffer.append(data) }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                self.respond(connection, head: buffer.subdata(in: 0..<end.lowerBound))
            } else if error != nil || complete || buffer.count > 8192 {
                connection.cancel()
            } else {
                self.read(connection, buffer)
            }
        }
    }

    private func respond(_ connection: NWConnection, head: Data) {
        let text = String(decoding: head, as: UTF8.self)
        let lines = text.components(separatedBy: "\r\n")
        let parts = lines.first?.split(separator: " ").map(String.init) ?? []
        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            headers[line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()] =
                line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
        }
        var response: HTTPResponse
        let head = parts.count == 3 && parts[0] == "HEAD"
        if parts.count != 3 || !(head || parts[0] == "GET") {
            response = HTTPResponse(status: 405, headers: [("Allow", "GET, HEAD")], body: Data("Method not allowed".utf8))
        } else {
            let target = parts[1]
            let pieces = target.split(separator: "?", maxSplits: 1).map(String.init)
            var query: [String: String] = [:]
            if pieces.count == 2 {
                for item in URLComponents(string: "/?" + pieces[1])?.queryItems ?? [] { query[item.name] = item.value ?? "" }
            }
            let path = pieces.first?.removingPercentEncoding ?? "/"
            response = handler(HTTPRequest(method: parts[0], path: path, query: query, headers: headers))
        }
        send(connection, Self.applyRange(response, header: headers["range"]), head: head)
    }

    /// Byte ranges for video (Safari and WebKit require them), including suffix ranges.
    static func applyRange(_ response: HTTPResponse, header: String?) -> HTTPResponse {
        var response = response
        guard response.contentType.hasPrefix("video/") else { return response }
        response.headers.append(("Accept-Ranges", "bytes"))
        guard response.status == 200, let header, header.lowercased().hasPrefix("bytes=") else { return response }
        let spec = header.dropFirst(6).split(separator: ",").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
        let bounds = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
        let size = response.body.count
        var start = -1, end = -1
        if bounds.count == 2 {
            if bounds[0].isEmpty, let suffix = Int(bounds[1]), suffix > 0 {
                start = max(0, size - suffix); end = size - 1
            } else if let first = Int(bounds[0]) {
                start = first
                end = bounds[1].isEmpty ? size - 1 : min(size - 1, Int(bounds[1]) ?? -1)
            }
        }
        if start < 0 || start > end || start >= size {
            response.status = 416
            response.headers.append(("Content-Range", "bytes */\(size)"))
            response.body = Data()
            return response
        }
        response.status = 206
        response.headers.append(("Content-Range", "bytes \(start)-\(end)/\(size)"))
        response.body = response.body.subdata(in: start..<(end + 1))
        return response
    }

    private static func reason(_ status: Int) -> String {
        switch status {
        case 200: return "OK"; case 202: return "Accepted"; case 206: return "Partial Content"
        case 301: return "Moved Permanently"; case 404: return "Not Found"; case 405: return "Method Not Allowed"
        case 410: return "Gone"; case 416: return "Range Not Satisfiable"; default: return "Status"
        }
    }

    private func send(_ connection: NWConnection, _ response: HTTPResponse, head: Bool) {
        var lines = ["HTTP/1.1 \(response.status) \(Self.reason(response.status))",
                     "Content-Type: \(response.contentType)",
                     "Content-Length: \(response.body.count)"]
        let all = response.headers + Self.security + [("Connection", "close")]
        if !response.headers.contains(where: { $0.0 == "Cache-Control" }) {
            lines.append("Cache-Control: " + (response.contentType.hasPrefix("video/") ? "private, max-age=3600" : "no-store"))
        }
        lines += all.map { "\($0.0): \($0.1)" }
        var payload = Data((lines.joined(separator: "\r\n") + "\r\n\r\n").utf8)
        if !head { payload.append(response.body) }
        connection.send(content: payload, completion: .contentProcessed { _ in connection.cancel() })
    }
}

/// MIME types for the bundled app files.
enum MIME {
    static func type(for path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "txt": return "text/plain; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        case "png": return "image/png"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }
}
