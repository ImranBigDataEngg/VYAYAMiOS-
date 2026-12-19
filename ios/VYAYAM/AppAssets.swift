import Foundation

/// Read-only access to the shared app files (Android's app/src/main/assets), bundled as "assets".
final class AppAssets {
    static let shared = AppAssets()

    let root: URL
    private let cache = NSCache<NSString, NSData>()

    init(bundle: Bundle = .main) {
        root = bundle.url(forResource: "assets", withExtension: nil)!.standardizedFileURL
        cache.totalCostLimit = 24 * 1024 * 1024
    }

    /// Accepts only simple relative paths (letters, digits, _ . / -) with no "..".
    static func safe(_ relative: String) -> Bool {
        !relative.isEmpty && !relative.contains("..") && !relative.hasPrefix("/")
            && relative.range(of: "^[A-Za-z0-9_./-]+$", options: .regularExpression) != nil
    }

    func data(_ relative: String) -> Data? {
        guard Self.safe(relative) else { return nil }
        if let hit = cache.object(forKey: relative as NSString) { return hit as Data }
        let url = root.appendingPathComponent(relative).standardizedFileURL
        guard url.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: url) else { return nil }
        cache.setObject(data as NSData, forKey: relative as NSString, cost: data.count)
        return data
    }

    func list(_ directory: String) -> Set<String> {
        Set((try? FileManager.default.contentsOfDirectory(atPath: root.appendingPathComponent(directory).path)) ?? [])
    }
}
