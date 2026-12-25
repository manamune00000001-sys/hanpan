// Draws the 한판 icon procedurally and writes every size the Mac app and the PWA need.
// Run from anywhere: swiftc -O -swift-version 5 tools/icon.swift -o /tmp/hp-icon && /tmp/hp-icon <project root>
import AppKit

let root = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : FileManager.default.currentDirectoryPath)
let space = CGColorSpace(name: CGColorSpace.sRGB)!

func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: space, components: [CGFloat(hex >> 16 & 255) / 255, CGFloat(hex >> 8 & 255) / 255, CGFloat(hex & 255) / 255, a])!
}
func gradient(_ stops: [(CGFloat, CGColor)]) -> CGGradient {
    CGGradient(colorsSpace: space, colors: stops.map { $0.1 } as CFArray, locations: stops.map { $0.0 })!
}

/// Deterministic, so the icon is identical on every run.
struct Random {
    var state: UInt64 = 0x9E3779B97F4A7C15
    mutating func next(_ range: ClosedRange<CGFloat>) -> CGFloat {
        state ^= state << 13; state ^= state >> 7; state ^= state << 17
        return range.lowerBound + CGFloat(state % 100_000) / 100_000 * (range.upperBound - range.lowerBound)
    }
}

enum Style {
    case mac        // rounded tile inside the standard macOS margin, drop shadow
    case tile       // rounded tile, almost edge to edge
    case fullBleed  // square, edge to edge (iOS rounds it)
    case maskable   // square, artwork inside the 80 % safe circle
}

func draw(_ ctx: CGContext, px: CGFloat, style: Style) {
    ctx.scaleBy(x: px / 1024, y: px / 1024)   // design space 1024×1024, y up
    ctx.interpolationQuality = .high
    let small = px <= 32

    let margin: CGFloat
    switch style { case .mac: margin = small ? 50 : 100; case .tile: margin = 24; default: margin = 0 }
    let tile = CGRect(x: margin, y: margin, width: 1024 - 2 * margin, height: 1024 - 2 * margin)
    let square = style == .fullBleed || style == .maskable
    let radius = square ? 0 : tile.width * 0.225
    let shape = CGPath(roundedRect: tile, cornerWidth: radius, cornerHeight: radius, transform: nil)

    if !square {
        ctx.saveGState()
        if style == .mac { ctx.setShadow(offset: CGSize(width: 0, height: -12 * px / 1024), blur: 26 * px / 1024, color: rgb(0x2b1606, 0.45)) }
        ctx.addPath(shape); ctx.setFillColor(rgb(0xdca45a)); ctx.fillPath()
        ctx.restoreGState()
    }

    ctx.saveGState()
    ctx.addPath(shape); ctx.clip()

    // wood
    ctx.drawLinearGradient(gradient([(0, rgb(0xf6cf8c)), (0.55, rgb(0xe8b468)), (1, rgb(0xcf8f45))]),
                           start: CGPoint(x: tile.minX, y: tile.maxY), end: CGPoint(x: tile.maxX, y: tile.minY),
                           options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    if !small {
        var random = Random()
        var y: CGFloat = -40
        while y < 1064 {
            let amp = random.next(4...18), phase = random.next(0...6.28), freq = random.next(0.004...0.008), tilt = random.next(-0.03...0.03)
            let path = CGMutablePath()
            for i in 0...64 {
                let x = CGFloat(i) * 16, p = CGPoint(x: x, y: y + tilt * x + amp * sin(x * freq + phase))
                if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
            }
            ctx.addPath(path)
            ctx.setStrokeColor(random.next(0...1) < 0.7 ? rgb(0xa8662a, random.next(0.06...0.17)) : rgb(0xfff0cc, random.next(0.08...0.2)))
            ctx.setLineWidth(random.next(2...9)); ctx.strokePath()
            y += random.next(12...30)
        }
    }

    // grid: five stones on the diagonal, three at 16/32 px where five would blur
    let count = small ? 3 : 5
    let span: CGFloat = style == .maskable ? 500 : tile.width * (small ? 0.54 : 0.645)
    let gap = span / CGFloat(count - 1), c: CGFloat = 512
    func line(_ i: Int) -> CGFloat { c - span / 2 + CGFloat(i) * gap }
    ctx.setStrokeColor(rgb(0x6b3d14, small ? 0.6 : 0.72)); ctx.setLineWidth(small ? 30 : 9)
    for i in -4...(count + 3) {
        let p = line(i)
        guard square || (p > tile.minX + 60 && p < tile.maxX - 60) else { continue }
        ctx.move(to: CGPoint(x: p, y: 0)); ctx.addLine(to: CGPoint(x: p, y: 1024))
        ctx.move(to: CGPoint(x: 0, y: p)); ctx.addLine(to: CGPoint(x: 1024, y: p))
    }
    ctx.strokePath()

    // stones, top left to bottom right
    let r = gap * (small ? 0.62 : 0.625)
    for i in 0..<count {
        stone(ctx, at: CGPoint(x: line(i), y: line(count - 1 - i)), r: r, black: i % 2 == 0, px: px, small: small)
    }

    // edge light and shade
    if !square && !small {
        ctx.addPath(shape); ctx.setStrokeColor(rgb(0x7a4516, 0.45)); ctx.setLineWidth(10); ctx.strokePath()
        ctx.addPath(CGPath(roundedRect: tile.insetBy(dx: 7, dy: 7), cornerWidth: radius - 7, cornerHeight: radius - 7, transform: nil))
        ctx.setStrokeColor(rgb(0xfff3d6, 0.45)); ctx.setLineWidth(5); ctx.strokePath()
    }
    ctx.restoreGState()
}

func stone(_ ctx: CGContext, at p: CGPoint, r: CGFloat, black: Bool, px: CGFloat, small: Bool) {
    let box = CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)
    let k = px / 1024   // shadows ignore the CTM
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: r * 0.10 * k, height: -r * 0.20 * k), blur: r * 0.32 * k, color: rgb(0x3a1c05, 0.6))
    ctx.setFillColor(black ? rgb(0x15161a) : rgb(0xf4efe4)); ctx.fillEllipse(in: box)
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addEllipse(in: box); ctx.clip()
    let light = CGPoint(x: p.x - r * 0.32, y: p.y + r * 0.38)
    let body = black
        ? gradient([(0, rgb(0x6a6e7a)), (0.35, rgb(0x33353d)), (1, rgb(0x08090b))])
        : gradient([(0, rgb(0xffffff)), (0.55, rgb(0xfaf6ee)), (1, rgb(0xcabfac))])
    ctx.drawRadialGradient(body, startCenter: light, startRadius: 0, endCenter: p, endRadius: r * 1.06, options: [.drawsAfterEndLocation])
    if !small {   // glossy highlight
        ctx.translateBy(x: p.x - r * 0.34, y: p.y + r * 0.48); ctx.rotate(by: 0.6); ctx.scaleBy(x: 1, y: 0.55)
        ctx.drawRadialGradient(gradient([(0, rgb(0xffffff, black ? 0.8 : 1)), (0.45, rgb(0xffffff, black ? 0.35 : 0.8)), (1, rgb(0xffffff, 0))]),
                               startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: r * 0.42, options: [])
    }
    ctx.restoreGState()
}

func write(_ path: String, _ px: Int, _ style: Style) {
    let opaque = style == .fullBleed || style == .maskable
    let info = opaque ? CGImageAlphaInfo.noneSkipLast : .premultipliedLast
    let ctx = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: info.rawValue)!
    draw(ctx, px: CGFloat(px), style: style)
    let url = root.appendingPathComponent(path)
    try! FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try! NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!.write(to: url)
}

write("icons/icon-192.png", 192, .tile)
write("icons/icon-512.png", 512, .tile)
write("icons/icon-maskable-512.png", 512, .maskable)
write("icons/apple-touch-icon-180.png", 180, .fullBleed)
write("icons/favicon-64.png", 64, .tile)

let set = "mac/icon.iconset"
for base in [16, 32, 128, 256, 512] {
    write("\(set)/icon_\(base)x\(base).png", base, .mac)
    write("\(set)/icon_\(base)x\(base)@2x.png", base * 2, .mac)
}
let tool = Process()
tool.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
tool.arguments = ["-c", "icns", root.appendingPathComponent(set).path, "-o", root.appendingPathComponent("mac/icon.icns").path]
try! tool.run(); tool.waitUntilExit()
guard tool.terminationStatus == 0 else { print("iconutil failed"); exit(1) }
try? FileManager.default.removeItem(at: root.appendingPathComponent(set))
print("icons written under \(root.path)")
