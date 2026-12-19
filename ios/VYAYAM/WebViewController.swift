import UIKit
import WebKit

/// iOS counterpart of MainActivity: hosts the shared VYAYAM pages and provides the native parts
/// (camera permission, photo picker, TV sharing, keep-awake, pause in background).
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private static let paper = UIColor(red: 246 / 255, green: 246 / 255, blue: 239 / 255, alpha: 1)
    private let app = AppServer()
    private var web: WKWebView!
    private var startURL: URL?
    private var tv: TvReceiver? {
        didSet { app.tv = tv }
    }
    private var tvGeneration = 0

    override func loadView() {
        let container = UIView()
        container.backgroundColor = Self.paper
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.allowsPictureInPictureMediaPlayback = false
        configuration.websiteDataStore = .default()
        configuration.userContentController.addUserScript(WKUserScript(
            source: "window.vyayamPlatform = 'ios';", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = Self.paper
        web.scrollView.backgroundColor = Self.paper
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.accessibilityIdentifier = "vyayam-web"
        web.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(web)
        // Keep pages, fixed controls and dialogs inside the safe area (notch, home indicator).
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: container.safeAreaLayoutGuide.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: container.safeAreaLayoutGuide.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: container.safeAreaLayoutGuide.trailingAnchor),
        ])
        // Swipe from the left edge = Android's back button.
        let back = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(edgeBack(_:)))
        back.edges = .left
        container.addGestureRecognizer(back)
        view = container
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        Self.excludeWebDataFromBackup()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(didEnterBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(willEnterForeground), name: UIApplication.willEnterForegroundNotification, object: nil)
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            let result = Result { try self.app.start() }
            DispatchQueue.main.async {
                switch result {
                case .success(let url):
                    self.startURL = url
                    self.web.load(URLRequest(url: url))
                case .failure:
                    self.showMessage("VYAYAM could not start", "Close the app completely and open it again.")
                }
            }
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

    /// The journal stays on this device: like Android (backup disabled), web data is kept out of
    /// iCloud and computer backups.
    static func excludeWebDataFromBackup() {
        guard let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
        for name in ["WebKit", "Caches"] {
            var url = library.appendingPathComponent(name, isDirectory: true)
            try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try? url.setResourceValues(values)
        }
    }

    private func isLocal(_ url: URL?) -> Bool {
        guard let url, let start = startURL else { return false }
        return url.scheme == "http" && url.host == "127.0.0.1" && url.port == start.port
    }

    private func run(_ script: String) {
        web?.evaluateJavaScript(script, completionHandler: nil)
    }

    // MARK: Lifecycle (Android onStop / onRestart)

    @objc private func didEnterBackground() {
        stopTv()
        run("window.pausePace && window.pausePace(); window.stopCoach && window.stopCoach(); window.pauseMovementGuide && window.pauseMovementGuide()")
    }

    @objc private func willEnterForeground() {
        run("!document.querySelector('#avatarSetup')?.open && window.showDailyQuote && window.showDailyQuote()")
    }

    @objc private func edgeBack(_ gesture: UIScreenEdgePanGestureRecognizer) {
        if gesture.state == .ended { run("window.vyayamBack && window.vyayamBack()") }
    }

    // MARK: Navigation: only the app's own start page loads; "/cast" opens the cast menu.

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if isLocal(url), url?.path == "/cast" {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated { chooseTv() }
            return
        }
        if action.targetFrame?.isMainFrame != false, isLocal(url), url?.path == startURL?.path {
            decisionHandler(.allow)
            return
        }
        if action.targetFrame?.isMainFrame == false, isLocal(url) {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)  // like Android: links never leave the app
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        stopTv()
        if let start = startURL { webView.load(URLRequest(url: start)) }  // saved sets resume from storage
    }

    // MARK: Camera (camera practice and TV-code scanning) — only for the app's own pages.

    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let ours = origin.protocol == "http" && origin.host == "127.0.0.1" && origin.port == Int(startURL?.port ?? -1)
        decisionHandler(ours && type == .camera ? .prompt : .deny)
    }

    // JavaScript dialogs (WKWebView shows nothing unless the app presents them).
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    // MARK: TV sharing

    private func showMessage(_ title: String, _ message: String) {
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    private func chooseTv() {
        if tv != nil { showTvAddress(); return }
        let alert = UIAlertController(title: "Cast to TV", message:
            "TV browser works on smart TVs, laptops, tablets and iPads in any modern browser (Chrome, Edge, Safari, Firefox, Silk). Put both devices on the same Wi-Fi, or connect them to this phone's hotspot. For whole-screen mirroring with sound, choose AirPlay.",
            preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "TV browser", style: .default) { [weak self] _ in self?.startTv() })
        alert.addAction(UIAlertAction(title: "AirPlay", style: .default) { [weak self] _ in
            self?.showMessage("AirPlay screen mirroring",
                "Open Control Center, tap Screen Mirroring and choose your Apple TV or AirPlay TV. VYAYAM then appears on the TV with sound.")
        })
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        present(alert, animated: true)
    }

    private func showTvAddress() {
        guard let receiver = tv else { return }
        let alert = UIAlertController(title: "Connect your TV", message:
            "On the same Wi-Fi or this phone's hotspot, open this address in the browser on your TV, laptop or tablet. It shows a QR code; scan it here. The screen stays on while sharing; keep VYAYAM open.\n\n" + receiver.pairingAddress,
            preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Scan TV code", style: .default) { [weak self] _ in self?.run("window.scanTvCode()") })
        alert.addAction(UIAlertAction(title: "Manual address", style: .default) { [weak self] _ in
            self?.showMessage("Manual TV connection",
                "Enter the full address in the TV browser. Anyone on the network with this address can view the guide and timer.\n\n" + receiver.address)
        })
        alert.addAction(UIAlertAction(title: "Stop sharing", style: .destructive) { [weak self] _ in self?.stopTv() })
        present(alert, animated: true)
    }

    private func startTv() {
        tvGeneration += 1
        let generation = tvGeneration
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let receiver: TvReceiver? = {
                guard let address = TvReceiver.candidateAddresses().first else { return nil }
                return try? TvReceiver(shownAddress: address)
            }()
            DispatchQueue.main.async {
                guard let self, generation == self.tvGeneration else { receiver?.close(); return }
                guard let receiver else {
                    self.showMessage("Cast to TV", "Connect the phone to Wi-Fi, or turn on its Personal Hotspot, and try again.")
                    return
                }
                self.tv = receiver
                // A locked phone stops sharing, so keep the screen awake while a TV follows along.
                UIApplication.shared.isIdleTimerDisabled = true
                self.run("window.tvConnected=true; window.refreshTv()")
                self.showTvAddress()
            }
        }
    }

    private func stopTv() {
        tvGeneration += 1
        tv?.close()
        tv = nil
        UIApplication.shared.isIdleTimerDisabled = false
        run("window.tvConnected=false")
    }
}
