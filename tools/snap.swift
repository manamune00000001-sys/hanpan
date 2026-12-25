// snap — offscreen page tester (WKWebView in a window that is never ordered on screen).
// Build: swiftc -O -swift-version 5 tools/snap.swift -o tools/snap
// Usage: tools/snap --url <file-or-http-url> [--size 390x844] [--scale 2] [--steps steps.json]
//                   [--js '<code>'] [--wait 800] [--out shot.png] [--storage keep|clear]
//                   [--allow-errors] [--timeout 60]
// JS may be an expression ("document.title") or statements with `return`; promises are awaited.
// Storage: default = throw-away store; keep = persistent between runs; clear = wipe that persistent store first.
import AppKit
import JavaScriptCore
import WebKit

setvbuf(stdout, nil, _IOLBF, 0)

func die(_ message: String, _ code: Int32 = 2) -> Never {
    print("[error] \(message)")
    exit(code)
}

// MARK: options

struct Step: Decodable { var js: String?; var wait: Int?; var out: String? }

struct Options {
    var url = "", size = CGSize(width: 390, height: 844), scale: CGFloat = 2
    var steps: [Step]?, js: String?, wait = 800, out: String?
    var storage = "", allowErrors = false, timeout = 60.0

    init(_ args: [String]) {
        var i = 0
        func value() -> String {
            i += 1
            guard i < args.count else { die("missing value for \(args[i - 1])") }
            return args[i]
        }
        while i < args.count {
            switch args[i] {
            case "--url": url = value()
            case "--size":
                let raw = value(), parts = raw.lowercased().split(separator: "x").compactMap { Double($0) }
                guard parts.count == 2, parts[0] > 0, parts[1] > 0 else { die("bad --size \(raw)") }
                size = CGSize(width: parts[0], height: parts[1])
            case "--scale":
                guard let s = Double(value()), s > 0, s <= 4 else { die("bad --scale") }
                scale = s
            case "--steps":
                let path = value()
                do { steps = try JSONDecoder().decode([Step].self, from: Data(contentsOf: URL(fileURLWithPath: path))) }
                catch { die("cannot read steps \(path): \(error)") }
            case "--js": js = value()
            case "--wait":
                guard let w = Int(value()), w >= 0 else { die("bad --wait") }
                wait = w
            case "--out": out = value()
            case "--storage":
                storage = value()
                guard ["keep", "clear"].contains(storage) else { die("--storage must be keep or clear") }
            case "--allow-errors": allowErrors = true
            case "--timeout":
                guard let t = Double(value()), t > 0 else { die("bad --timeout") }
                timeout = t
            default: die("unknown option \(args[i])")
            }
            i += 1
        }
        if url.isEmpty { die("usage: snap --url <file-or-http-url> [--size WxH] [--scale N] [--steps f.json] [--js code] [--wait ms] [--out f.png] [--storage keep|clear] [--allow-errors] [--timeout s]") }
    }
}

/// Accepts http(s)://, file:// or a plain path; a plain path may carry ?query / #hash.
func resolveURL(_ raw: String) -> URL {
    if raw.contains("://") {
        guard let u = URL(string: raw) else { die("bad --url \(raw)") }
        return u
    }
    if FileManager.default.fileExists(atPath: raw) { return URL(fileURLWithPath: raw) }
    let cut = raw.firstIndex(where: { $0 == "?" || $0 == "#" }) ?? raw.endIndex
    let base = URL(fileURLWithPath: String(raw[..<cut]))
    return URL(string: base.absoluteString + raw[cut...]) ?? base
}

// MARK: injected script

let injected = #"""
(() => {
  const send = (level, text) => { try { webkit.messageHandlers.snap.postMessage({ level, text: String(text) }); } catch (_) {} };
  const show = (v) => {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.name + ': ' + v.message + (v.stack ? '\n    ' + v.stack.trim().split('\n').slice(0, 6).join('\n    ') : '');
    try { const s = JSON.stringify(v); return s === undefined ? String(v) : s; } catch (_) { return String(v); }
  };
  for (const [name, level] of [['error', 'error'], ['warn', 'warn'], ['log', 'log'], ['info', 'log']]) {
    const original = console[name].bind(console);
    console[name] = (...a) => { send(level, a.map(show).join(' ')); original(...a); };
  }
  addEventListener('error', (e) => {
    if (e instanceof ErrorEvent) {
      send('error', (e.error ? show(e.error) : e.message) + ' @ ' + e.filename + ':' + e.lineno + ':' + e.colno);
    } else if (e.target && e.target !== window) {
      send('error', 'failed to load <' + e.target.tagName.toLowerCase() + '> ' + (e.target.src || e.target.href || ''));
    }
  }, true);
  addEventListener('unhandledrejection', (e) => send('error', 'unhandled rejection: ' + show(e.reason)));

  // Synthetic pointers are unknown to WebKit, so capturing them would throw in the page's handlers.
  const PID = 9001;
  for (const name of ['setPointerCapture', 'releasePointerCapture']) {
    const original = Element.prototype[name];
    Element.prototype[name] = function (id) { if (id !== PID) return original.call(this, id); };
  }

  window.__tap = (target, y) => {
    let x = target, wanted = null;
    if (typeof target !== 'number') {
      wanted = typeof target === 'string' ? document.querySelector(target) : target;
      if (!wanted) throw new Error('__tap: no element for ' + target);
      let r = wanted.getBoundingClientRect();
      if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) {
        wanted.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        r = wanted.getBoundingClientRect();
      }
      if (!r.width || !r.height) throw new Error('__tap: element has no size: ' + target);
      x = r.left + r.width / 2; y = r.top + r.height / 2;
    }
    const el = document.elementFromPoint(x, y);
    if (!el) throw new Error('__tap: nothing at ' + x + ',' + y);
    const name = (n) => n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).join('.') : '');
    if (wanted && el !== wanted && !wanted.contains(el) && !el.contains(wanted)) {
      send('warn', '__tap: ' + name(wanted) + ' is covered by ' + name(el) + ' — the tap lands there');
    }
    const fire = (type, C, buttons, extra) => el.dispatchEvent(new C(type, {
      bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons, ...extra }));
    const pointer = { pointerId: PID, pointerType: 'touch', isPrimary: true, width: 24, height: 24 };
    const compat = fire('pointerdown', PointerEvent, 1, { ...pointer, pressure: 0.5 });
    if (compat && fire('mousedown', MouseEvent, 1)) {
      const f = el.closest('input,textarea,select,button,a[href],[tabindex],[contenteditable]');
      if (f) f.focus({ preventScroll: true });
    }
    fire('pointerup', PointerEvent, 0, { ...pointer, pressure: 0 });
    if (compat) fire('mouseup', MouseEvent, 0);
    if (el.isConnected) fire('click', MouseEvent, 0);
    return name(el) + ' @ ' + Math.round(x) + ',' + Math.round(y);
  };
})();
"""#

// MARK: offscreen window

/// Never ordered in. It only *claims* to be visible so WebKit keeps timers,
/// requestAnimationFrame and rendering running at the requested pixel density.
final class GhostWindow: NSWindow {
    var fakeScale: CGFloat = 2
    override var isVisible: Bool { true }
    override var occlusionState: NSWindow.OcclusionState { .visible }
    override var screen: NSScreen? { NSScreen.screens.first }
    override var backingScaleFactor: CGFloat { fakeScale }
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

// MARK: runner

final class Runner: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let options: Options
    var window: GhostWindow!
    var web: WKWebView!
    var errors = 0
    var loaded: CheckedContinuation<Void, Never>?

    init(_ options: Options) { self.options = options }

    func fail(_ message: String) { errors += 1; print("[error] \(message)") }

    @MainActor func run() async {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        // Same setting as the Mac app: sibling files count as same-origin, so script errors keep their details.
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.websiteDataStore = options.storage.isEmpty ? .nonPersistent() : .default()
        if options.storage == "clear" {
            await config.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
        }
        config.userContentController.add(self, name: "snap")
        config.userContentController.addUserScript(WKUserScript(source: injected, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let frame = CGRect(origin: .zero, size: options.size)
        window = GhostWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: true)
        window.fakeScale = options.scale
        window.isReleasedWhenClosed = false
        web = WKWebView(frame: frame, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        window.contentView = web

        let url = resolveURL(options.url)
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            loaded = c
            if url.isFileURL {
                guard FileManager.default.fileExists(atPath: url.path) else { die("no such file: \(url.path)", 1) }
                // tools/x.html etc. get the project root when an index.html sits one level up.
                web.loadFileURL(url, allowingReadAccessTo: projectRoot(for: url))
            } else {
                web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
            }
        }
        await pause(options.wait)

        if let steps = options.steps {
            for (i, step) in steps.enumerated() {
                if let js = step.js { await evaluate(js, label: "[step \(i + 1)] result") }
                await pause(step.wait ?? (step.js == nil ? 0 : 300))
                if let out = step.out { await snapshot(to: out) }
            }
        }
        if options.steps == nil || options.js != nil || options.out != nil {
            if let js = options.js {
                await evaluate(js, label: "[result]")
                await pause(options.wait)
            }
            if let out = options.out { await snapshot(to: out) }
        }
        finish()
    }

    func finish() -> Never {
        if errors > 0 { print("[snap] \(errors) error(s)\(options.allowErrors ? " (allowed)" : "")") }
        exit(errors > 0 && !options.allowErrors ? 1 : 0)
    }

    func projectRoot(for url: URL) -> URL {
        let dir = url.deletingLastPathComponent(), parent = dir.deletingLastPathComponent()
        let hasIndex = FileManager.default.fileExists(atPath: parent.appendingPathComponent("index.html").path)
        return hasIndex && url.lastPathComponent != "index.html" ? parent : dir
    }

    func pause(_ ms: Int) async { try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000) }

    func parses(_ source: String) -> Bool {
        let ctx = JSGlobalContextCreate(nil)!, text = JSStringCreateWithCFString(source as CFString)!
        defer { JSStringRelease(text); JSGlobalContextRelease(ctx) }
        return JSCheckScriptSyntax(ctx, text, nil, 1, nil)
    }

    @MainActor func evaluate(_ code: String, label: String) async {
        let tail = "; if (__r === undefined) return 'undefined'; try { const s = JSON.stringify(__r); return s === undefined ? String(__r) : s; } catch (_) { return String(__r); }"
        var expression = code.trimmingCharacters(in: .whitespacesAndNewlines)
        while expression.hasSuffix(";") { expression.removeLast() }
        let source = "const __r = await (\n\(expression)\n)"
        // Decide up front (JavaScriptCore parses without running) whether this is an expression or a function body.
        let isExpression = parses("(async () => { \(source) })")
        let body = (isExpression ? source : "const __r = await (async () => {\n\(code)\n})()") + tail
        do {
            let value = try await web.callAsyncJavaScript(body, arguments: [:], in: nil, contentWorld: .page)
            print("\(label) \(value as? String ?? "undefined")")
        } catch {
            let info = (error as NSError).userInfo
            let message = info["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
            fail("\(label): \(message)")
        }
    }

    @MainActor func snapshot(to path: String) async {
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        do {
            let image = try await web.takeSnapshot(configuration: config)
            let w = Int((options.size.width * options.scale).rounded()), h = Int((options.size.height * options.scale).rounded())
            guard var cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return fail("snapshot has no pixels") }
            if cg.width != w || cg.height != h {
                let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
                ctx.interpolationQuality = .high
                ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
                print("[snap] note: resampled \(cg.width)x\(cg.height)")
                cg = ctx.makeImage()!
            }
            let url = URL(fileURLWithPath: path)
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            guard let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]) else { return fail("PNG encoding failed") }
            try png.write(to: url)
            print("[shot] \(url.path) \(w)x\(h)")
        } catch { fail("snapshot \(path): \(error.localizedDescription)") }
    }

    // WKScriptMessageHandler
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let level = body["level"] as? String else { return }
        if level == "error" { errors += 1 }
        print("[\(level)] \(body["text"] as? String ?? "")")
    }

    // WKNavigationDelegate
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { loaded?.resume(); loaded = nil }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { navigationFailed(e) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { navigationFailed(e) }
    func navigationFailed(_ error: Error) {
        fail("navigation failed: \(error.localizedDescription)")
        if loaded != nil { exit(1) }
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if r.isForMainFrame, let http = r.response as? HTTPURLResponse, http.statusCode >= 400 { die("HTTP \(http.statusCode) for \(http.url?.absoluteString ?? "")", 1) }
        decisionHandler(.allow)
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { die("web content process crashed", 1) }

    // WKUIDelegate: dialogs are answered automatically, popups are only reported.
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        print("[dialog] alert: \(m)"); done()
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        print("[dialog] confirm: \(m) -> true"); done(true)
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText d: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        print("[dialog] prompt: \(p) -> \(d ?? "")"); done(d ?? "")
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        print("[popup] \(a.request.url?.absoluteString ?? "")"); return nil
    }
}

let options = Options(Array(CommandLine.arguments.dropFirst()))
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)   // no Dock icon, no menu bar, cannot become active
let runner = Runner(options)
DispatchQueue.main.asyncAfter(deadline: .now() + options.timeout) { die("timeout after \(Int(options.timeout)) s", 1) }
Task { @MainActor in await runner.run() }
app.run()
