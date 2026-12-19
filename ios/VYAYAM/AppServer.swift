import Foundation

/// Serves the app's own pages to the in-app web view on loopback. http://127.0.0.1 is a secure
/// context, so camera practice and QR scanning (getUserMedia) work, and WebKit gets the byte
/// ranges it needs for video. The port is fixed because saved data belongs to this exact origin.
final class AppServer {
    static let port: UInt16 = 47821
    static var origin: String { "http://127.0.0.1:\(port)" }

    private let assets: AppAssets
    private var server: HTTPServer?
    /// The active TV receiver, if sharing is on. Read on the server queue.
    var tv: TvReceiver? {
        get { lock.lock(); defer { lock.unlock() }; return _tv }
        set { lock.lock(); _tv = newValue; lock.unlock() }
    }
    private var _tv: TvReceiver?
    private let lock = NSLock()

    init(assets: AppAssets = .shared) {
        self.assets = assets
    }

    /// Returns the URL of the start page.
    func start() throws -> URL {
        if server == nil {
            server = try HTTPServer(scope: .loopback, preferredPort: Self.port, fallback: true) { [weak self] request in
                self?.route(request) ?? .notFound()
            }
        }
        return URL(string: "http://127.0.0.1:\(server!.port)/index.html")!
    }

    func route(_ request: HTTPRequest) -> HTTPResponse {
        switch request.path {
        case "/tv-pair":
            let ok = tv?.approve(request.query["ticket"]) ?? false
            return HTTPResponse(status: ok ? 200 : 410, body: Data((ok ? "OK" : "Expired").utf8))
        case "/tv-state":
            tv?.update(request.query)
            return HTTPResponse(status: 200, body: Data())
        case "/":
            return HTTPResponse(status: 301, headers: [("Location", "/index.html")], body: Data())
        default:
            let relative = String(request.path.dropFirst())
            guard let data = assets.data(relative) else { return .notFound() }
            return HTTPResponse(status: 200, contentType: MIME.type(for: relative), headers: [("Cache-Control", "no-cache")], body: data)
        }
    }
}
