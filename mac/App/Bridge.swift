import AppKit
import UniformTypeIdentifiers
import WebKit

/// What the screens ask the app for: disk, key, window.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    let vault: Vault
    private let secret: Secret
    var onLook: ((_ dark: Bool, _ lang: String) -> Void)?
    var onMoney: ((Bool) -> Void)?

    init(vault: Vault, secret: Secret) {
        self.vault = vault
        self.secret = secret
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == Pages.scheme, let body = m.body as? [String: Any], let op = body["op"] as? String else { return (nil, "refused") }
        do { return (try await run(op, body, m.webView?.window), nil) } catch { return (nil, "\(op): \(error)") }
    }

    private func rows(_ v: Any?, _ key: String) -> [Vault.Row] {
        (v as? [[String: Any]] ?? []).compactMap { d in (d[key] as? String).map { Vault.Row(id: $0, json: d["json"] as? String) } }
    }
    private func run(_ op: String, _ b: [String: Any], _ window: NSWindow?) async throws -> Any? {
        let id = b["id"] as? String ?? ""
        switch op {
        case "load":
            let r = try await vault.load()
            return ["records": r.records, "kv": r.kv]
        case "save": try await vault.save(records: rows(b["records"], "id"), kv: rows(b["kv"], "k"))
        case "clear": try await vault.clear(records: rows(b["records"], "id"), kv: rows(b["kv"], "k"), keepPhotos: Set(b["photos"] as? [String] ?? []))
        case "backup": try await vault.backup(label: b["label"] as? String ?? "day")
        case "getPhoto": return try await vault.photo(id)?.base64EncodedString()
        case "putPhoto":
            guard let s = b["data"] as? String, let data = Data(base64Encoded: s) else { throw Vault.Failure(description: "bad photo") }
            try await vault.putPhoto(id, data)
        case "dropPhotos": try await vault.dropPhotos(b["ids"] as? [String] ?? [])
        case "photoIds": return await vault.photoIds()
        case "getToken": return try secret.read()
        case "setToken": try secret.write(b["token"] as? String ?? "")
        case "look": onLook?(b["dark"] as? Bool ?? true, b["lang"] as? String ?? "ru")
        case "money": onMoney?(b["on"] as? Bool ?? false)
        case "drag": if let window { drag(window, twice: b["twice"] as? Bool ?? false) }
        case "saveFile": return try await saveFile(b["name"] as? String ?? "Tally.json", b["text"] as? String ?? "", window)
        default: throw Vault.Failure(description: "unknown")
        }
        return true
    }

    private func saveFile(_ name: String, _ text: String, _ window: NSWindow?) async throws -> Bool {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.allowedContentTypes = [.json]
        let answer = if let window { await panel.beginSheetModal(for: window) } else { await panel.begin() }
        guard answer == .OK, let url = panel.url else { return false }
        try Data(text.utf8).write(to: url, options: .atomic)
        return true
    }

    /// The window is dragged by the top of the page. A double click does what the Mac is set to do.
    private func drag(_ w: NSWindow, twice: Bool) {
        if twice {
            switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
            case "Minimize": w.performMiniaturize(nil)
            case "None": break
            default: w.performZoom(nil)
            }
            return
        }
        guard NSEvent.pressedMouseButtons & 1 == 1 else { return }
        if let e = NSApp.currentEvent, e.type == .leftMouseDown, e.window === w { w.performDrag(with: e); return }
        let at = w.convertPoint(fromScreen: NSEvent.mouseLocation)
        if let e = NSEvent.mouseEvent(with: .leftMouseDown, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: w.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1) { w.performDrag(with: e) }
    }
}
