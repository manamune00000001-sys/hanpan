// 한판 — AppKit + WKWebView shell around Contents/Resources/game/index.html. Built by mac/build.sh.
import AppKit
import WebKit

let smoke = CommandLine.arguments.contains("--smoke")
let info = Bundle.main.infoDictionary ?? [:]
let appVersion = info["CFBundleShortVersionString"] as? String ?? "0"
let appName = info["CFBundleDisplayName"] as? String ?? "한판"

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    let gameDir = Bundle.main.resourceURL!.appendingPathComponent("game", isDirectory: true)

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = smoke ? .nonPersistent() : .default()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.enableElementFullscreen()
        // The game is a set of local sibling files: let them count as same-origin (Workers, fetch, readable errors).
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.userContentController.add(self, name: "hp")
        config.userContentController.addUserScript(WKUserScript(
            source: "window.HP_NATIVE = {platform:'mac', version:'\(appVersion)'};",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let size = NSSize(width: 1180, height: 860)
        web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsMagnification = false

        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: true)
        window.title = "한판"
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width: 380, height: 620)
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.tabbingMode = .disallowed
        window.backgroundColor = NSColor(srgbRed: 0xf4 / 255, green: 0xe7 / 255, blue: 0xcf / 255, alpha: 1)
        window.contentView = web

        if smoke {
            DispatchQueue.main.asyncAfter(deadline: .now() + 20) { self.smokeFail("timeout") }
        } else {
            buildMenu()
            window.center()
            window.setFrameAutosaveName("HanpanMain")
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(web)
            NSApp.activate(ignoringOtherApps: true)
        }
        loadGame()
    }

    func loadGame() {
        web.loadFileURL(gameDir.appendingPathComponent("index.html"), allowingReadAccessTo: gameDir)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // MARK: menu

    func buildMenu() {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let m = NSMenu(title: title), holder = NSMenuItem()
            items.forEach(m.addItem)
            holder.submenu = m
            bar.addItem(holder)
            return m
        }
        func item(_ title: String, _ action: Selector, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            i.target = target
            return i
        }
        _ = menu(appName, [
            item("\(appName)에 관하여", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("\(appName) 가리기", #selector(NSApplication.hide(_:)), "h"),
            item("기타 가리기", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("\(appName) 종료", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = menu("편집", [
            item("실행 취소", Selector(("undo:")), "z"),
            item("다시 실행", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("오려두기", #selector(NSText.cut(_:)), "x"),
            item("복사하기", #selector(NSText.copy(_:)), "c"),
            item("붙여넣기", #selector(NSText.paste(_:)), "v"),
            item("전체 선택", #selector(NSText.selectAll(_:)), "a"),
        ])
        _ = menu("보기", [
            item("새로 고침", #selector(reload), "r", target: self),
            .separator(),
            item("실제 크기", #selector(zoomReset), "0", target: self),
            item("확대", #selector(zoomIn), "=", target: self),
            item("축소", #selector(zoomOut), "-", target: self),
            .separator(),
            item("전체 화면 시작", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        NSApp.windowsMenu = menu("윈도우", [
            item("닫기", #selector(NSWindow.performClose(_:)), "w"),
            item("최소화", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("확대/축소", #selector(NSWindow.performZoom(_:))),
        ])
        NSApp.mainMenu = bar
    }

    @objc func reload() { loadGame() }
    @objc func zoomReset() { web.pageZoom = 1 }
    @objc func zoomIn() { web.pageZoom = min(web.pageZoom * 1.1, 3) }
    @objc func zoomOut() { web.pageZoom = max(web.pageZoom / 1.1, 0.5) }

    // MARK: page → app

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "copy":
            guard let text = body["text"] as? String else { return }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        case "openURL":
            if let raw = body["url"] as? String, let url = URL(string: raw) { openExternally(url) }
        default: break
        }
    }

    func openExternally(_ url: URL) {
        guard !smoke, let scheme = url.scheme?.lowercased(), ["http", "https", "mailto", "sms", "tel"].contains(scheme) else { return }
        NSWorkspace.shared.open(url)
    }

    // MARK: navigation

    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // The main frame only ever shows the bundled game; everything else goes to the default app.
        // (targetFrame is nil for target=_blank, which createWebViewWith handles.)
        guard let url = action.request.url, action.targetFrame?.isMainFrame == true, !url.isFileURL, url.scheme != "about" else {
            return decisionHandler(.allow)
        }
        decisionHandler(.cancel)
        openExternally(url)
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { openExternally(url) }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        if smoke { smokeFail("web content process crashed") }
        loadGame()
    }

    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { if smoke { smokeFail(e.localizedDescription) } }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if smoke { smokeFail(e.localizedDescription) } }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        guard smoke else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            self.web.evaluateJavaScript("[document.title, window.HP_NATIVE ? HP_NATIVE.platform + ' ' + HP_NATIVE.version : '']") { value, error in
                guard let v = value as? [String], error == nil else { self.smokeFail(error?.localizedDescription ?? "no title") }
                if v[1] != "mac \(appVersion)" { self.smokeFail("HP_NATIVE not injected") }
                print("SMOKE OK \(v[0])")
                exit(0)
            }
        }
    }
    func smokeFail(_ why: String) -> Never { print("SMOKE FAIL \(why)"); exit(1) }

    // MARK: dialogs

    func alert(_ text: String, cancel: Bool, field: NSTextField? = nil, done: @escaping (Bool) -> Void) {
        if smoke { return done(false) }
        let a = NSAlert()
        a.messageText = "한판"
        a.informativeText = text
        a.addButton(withTitle: "확인")
        if cancel { a.addButton(withTitle: "취소") }
        if let field { a.accessoryView = field; a.window.initialFirstResponder = field }
        a.beginSheetModal(for: window) { done($0 == .alertFirstButtonReturn) }
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        alert(m, cancel: false) { _ in done() }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        alert(m, cancel: true, done: done)
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText d: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        field.stringValue = d ?? ""
        alert(p, cancel: true, field: field) { done($0 ? field.stringValue : nil) }
    }
}

extension WKPreferences {
    func enableElementFullscreen() {
        if #available(macOS 12.3, *) { isElementFullscreenEnabled = true }
    }
}

setvbuf(stdout, nil, _IOLBF, 0)
if smoke {
    // Must happen before NSApplication exists, or the app would register with a Dock icon for a moment.
    let raw = Unmanaged.passUnretained(CFBundleGetInfoDictionary(CFBundleGetMainBundle())).toOpaque()
    let dict = Unmanaged<CFMutableDictionary>.fromOpaque(raw).takeUnretainedValue() as NSMutableDictionary
    dict["LSBackgroundOnly"] = "1"
}
let app = NSApplication.shared
app.setActivationPolicy(smoke ? .prohibited : .regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
