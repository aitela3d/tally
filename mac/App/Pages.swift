import UniformTypeIdentifiers
import WebKit

/// Serves the screens from the app itself at tally://app/. No network is involved.
final class Pages: NSObject, WKURLSchemeHandler {
    static let scheme = "tally"
    static let start = URL(string: "tally://app/index.html")!
    private let root = Bundle.main.resourceURL!.appending(path: "mac").standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appending(path: path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: nil, headerFields: nil)!)
            task.didFinish()
            return
        }
        let type = file.pathExtension == "js" ? "text/javascript" : UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let text = ["js", "css", "html", "json", "svg"].contains(file.pathExtension)
        task.didReceive(
            HTTPURLResponse(
                url: url, statusCode: 200, httpVersion: nil,
                headerFields: ["Content-Type": text ? "\(type); charset=utf-8" : type, "Content-Length": "\(data.count)", "Cache-Control": "no-store"])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}
