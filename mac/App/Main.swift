import AppKit
import WebKit

@main
@MainActor
final class Main: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var bridge: Bridge!
    private var lang = UserDefaults.standard.string(forKey: "lang") ?? (Locale.preferredLanguages.first?.hasPrefix("ru") == true ? "ru" : "en")
    private var money = UserDefaults.standard.bool(forKey: "money")
    private var leaving = false
    private var shown = ""

    static func main() {
        // The system adds these items again on every menu change; ours are there once.
        UserDefaults.standard.register(defaults: ["NSFullScreenMenuItemEverywhere": false, "NSDisabledDictationMenuItem": true, "NSDisabledCharacterPaletteMenuItem": true])
        let app = NSApplication.shared, me = Main()
        app.delegate = me
        app.setActivationPolicy(.regular)
        withExtendedLifetime(me) { app.run() }
    }

    /// A debug build can work in a folder of its own and leave the real entries alone.
    private var trial: String? {
        #if DEBUG
        ProcessInfo.processInfo.environment["TALLY_TRIAL"]
        #else
        nil
        #endif
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        NSWindow.allowsAutomaticWindowTabbing = false
        let home = URL.applicationSupportDirectory.appending(path: trial.map { "Tally-\($0)" } ?? "Tally")
        #if DEBUG
        // Trial folders of earlier runs are not needed any more.
        if trial != nil, ProcessInfo.processInfo.environment["TALLY_CLEAN"] != nil {
            for f in (try? FileManager.default.contentsOfDirectory(at: .applicationSupportDirectory, includingPropertiesForKeys: nil)) ?? [] where f.lastPathComponent.hasPrefix("Tally-") { try? FileManager.default.removeItem(at: f) }
        }
        #endif
        bridge = Bridge(vault: Vault(home: home), secret: Secret(account: trial ?? "main"))
        bridge.onLook = { [weak self] in self?.look(dark: $0, lang: $1) }
        bridge.onMoney = { [weak self] in self?.setMoney($0) }

        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Pages(), forURLScheme: Pages.scheme)
        c.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "tally")
        c.mediaTypesRequiringUserActionForPlayback = []
        c.websiteDataStore = trial == nil ? .default() : .nonPersistent()
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "Tally"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width: 860, height: 600)
        window.collectionBehavior = [.fullScreenPrimary]
        window.tabbingMode = .disallowed
        window.delegate = self
        window.center()
        if trial == nil { window.setFrameAutosaveName("main") }
        window.contentView = web
        look(dark: UserDefaults.standard.object(forKey: "dark") as? Bool ?? true, lang: lang)
        // The window appears when the screen is already drawn: no white flash.
        web.alphaValue = 0
        web.load(URLRequest(url: Pages.start))
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    private func look(dark: Bool, lang: String) {
        window.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
        let color = dark ? NSColor(srgbRed: 0x0F / 255, green: 0x13 / 255, blue: 0x12 / 255, alpha: 1) : NSColor(srgbRed: 0xF3 / 255, green: 0xF5 / 255, blue: 0xF3 / 255, alpha: 1)
        window.backgroundColor = color
        web.underPageBackgroundColor = color
        self.lang = lang
        let d = UserDefaults.standard
        if trial == nil {
            d.set(dark, forKey: "dark")
            d.set(lang, forKey: "lang")
            d.set([lang], forKey: "AppleLanguages")
        }
        menu()
    }
    private func setMoney(_ on: Bool) {
        money = on
        if trial == nil { UserDefaults.standard.set(on, forKey: "money") }
        menu()
    }
    private func menu() {
        guard shown != "\(lang) \(money)" else { return }
        shown = "\(lang) \(money)"
        NSApp.mainMenu = Menu(ru: lang == "ru", money: money, target: self, command: #selector(command(_:))).build()
    }
    @objc private func command(_ i: NSMenuItem) {
        guard let name = i.representedObject as? String else { return }
        window.makeKeyAndOrderFront(nil)
        web.callAsyncJavaScript("window.tally?.(name)", arguments: ["name": name], in: nil, in: .page)
    }

    // MARK: Quit

    func windowShouldClose(_ w: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }
    func applicationSupportsSecureRestorableState(_ a: NSApplication) -> Bool { true }
    /// The app quits once everything is on the disk, but never waits longer than six seconds.
    func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
        guard !leaving else { return .terminateLater }
        leaving = true
        Task {
            await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
                var open = true
                let end = { @MainActor in if open { open = false; done.resume() } }
                web.callAsyncJavaScript("return window.tallyFlush ? await window.tallyFlush() : true", arguments: [:], in: nil, in: .page) { _ in end() }
                Task { try? await Task.sleep(for: .seconds(6)); end() }
            }
            await bridge.vault.close()
            a.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    // MARK: Page

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        NSAnimationContext.runAnimationGroup { $0.duration = 0.12; w.animator().alphaValue = 1 }
        #if DEBUG
        if trial != nil, let script = ProcessInfo.processInfo.environment["TALLY_SCRIPT"] { rehearse(script) }
        #endif
    }
    #if DEBUG
    /// A hands-free run: a script in the page, its answer in the output, a picture of the window, a normal quit.
    private func rehearse(_ script: String) {
        web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [self] r in
            print("ANSWER", (try? r.get()) ?? "\(r)")
            web.takeSnapshot(with: nil) { image, _ in
                if let image, let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) { print("SHOT", png.base64EncodedString()) }
                print("MENU", NSApp.mainMenu!.items.map { $0.submenu!.title + ":" + $0.submenu!.items.map(\.title).joined(separator: "|") })
                if ProcessInfo.processInfo.environment["TALLY_STAY"] == nil { NSApp.terminate(nil) }
            }
        }
    }
    #endif
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.load(URLRequest(url: Pages.start)) }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = a.request.url else { return .cancel }
        if url.scheme == Pages.scheme { return .allow }
        if a.navigationType == .linkActivated { outside(url) }
        return .cancel
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = a.request.url { outside(url) }
        return nil
    }
    private func outside(_ url: URL) { if ["https", "http"].contains(url.scheme) { NSWorkspace.shared.open(url) } }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        return await panel.beginSheetModal(for: window) == .OK ? panel.urls : nil
    }
}
