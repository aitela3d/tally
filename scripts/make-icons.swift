// The icon: four strokes crossed by a fifth. With margins and rounding for the Mac, without them for the iPhone, which cuts the corners itself.
// swift scripts/make-icons.swift
import AppKit
import ImageIO
import UniformTypeIdentifiers

let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let space = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: a) }
func draw(_ px: Int, mac: Bool, to file: URL) {
    let s = CGFloat(px)
    let ctx = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: (mac ? CGImageAlphaInfo.premultipliedLast : .noneSkipLast).rawValue)!
    let box = mac ? CGRect(x: s * 100 / 1024, y: s * 100 / 1024, width: s * 824 / 1024, height: s * 824 / 1024) : CGRect(x: 0, y: 0, width: s, height: s)
    if mac {
        let plate = CGPath(roundedRect: box, cornerWidth: box.width * 0.225, cornerHeight: box.width * 0.225, transform: nil)
        ctx.saveGState(); ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.01), blur: s * 0.022, color: color(0, 0.3)); ctx.addPath(plate); ctx.setFillColor(color(0x0B5C40)); ctx.fillPath(); ctx.restoreGState()
        ctx.addPath(plate); ctx.clip()
    }
    let g = CGGradient(colorsSpace: space, colors: [color(0x127A56), color(0x084631)] as CFArray, locations: [0, 1])!
    ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: box.maxY), end: CGPoint(x: 0, y: box.minY), options: [])
    ctx.setLineCap(.round); ctx.setStrokeColor(color(0xF1F5F2)); ctx.setLineWidth(box.width * 0.058)
    let gap = box.width * 0.135, x0 = box.midX - gap * 1.5, h = box.width * 0.215
    for i in 0..<4 { ctx.move(to: CGPoint(x: x0 + CGFloat(i) * gap, y: box.midY - h)); ctx.addLine(to: CGPoint(x: x0 + CGFloat(i) * gap, y: box.midY + h)) }
    ctx.move(to: CGPoint(x: box.midX - box.width * 0.315, y: box.midY - box.width * 0.128)); ctx.addLine(to: CGPoint(x: box.midX + box.width * 0.315, y: box.midY + box.width * 0.128))
    ctx.strokePath()
    try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    let out = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(out, ctx.makeImage()!, nil); CGImageDestinationFinalize(out)
}
for (n, p) in [("apple-touch-icon", 180), ("icon-192", 192), ("icon-512", 512)] { draw(p, mac: false, to: root.appendingPathComponent("public/\(n).png")) }
let set = root.appendingPathComponent("mac/Assets.xcassets/AppIcon.appiconset")
var images: [[String: String]] = []
for pt in [16, 32, 128, 256, 512] { for k in [1, 2] { let n = "icon_\(pt)x\(pt)@\(k)x.png"; draw(pt * k, mac: true, to: set.appendingPathComponent(n)); images.append(["idiom": "mac", "size": "\(pt)x\(pt)", "scale": "\(k)x", "filename": n]) } }
let info = ["author": "xcode", "version": 1] as [String: Any]
try! JSONSerialization.data(withJSONObject: ["images": images, "info": info], options: [.prettyPrinted, .sortedKeys]).write(to: set.appendingPathComponent("Contents.json"))
try! JSONSerialization.data(withJSONObject: ["info": info], options: [.prettyPrinted]).write(to: root.appendingPathComponent("mac/Assets.xcassets/Contents.json"))
