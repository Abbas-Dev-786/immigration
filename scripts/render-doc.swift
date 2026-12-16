// render-doc.swift — renders a plain-text document to a PNG or JPEG image using
// CoreText (macOS). Used only to generate the synthetic "scanned" fixture
// documents (D2, D7). Not part of the runtime application.
//
// Usage: swift render-doc.swift <out.png|out.jpg> <width> <height> <fontSize> <fontName> <rtl:0|1> <textFile>

import Foundation
import AppKit
import CoreGraphics
import CoreText
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count >= 8 else {
    FileHandle.standardError.write("usage: render-doc.swift <out.png|out.jpg> <w> <h> <fontSize> <fontName> <rtl:0|1> <textFile>\n".data(using: .utf8)!)
    exit(1)
}

let outPath = args[1]
let width = Int(args[2])!
let height = Int(args[3])!
let fontSize = CGFloat(Double(args[4])!)
let fontName = args[5]
let rtl = args[6] == "1"
let textFile = args[7]

let background = CGColor(red: 0.98, green: 0.97, blue: 0.94, alpha: 1)
let ink = CGColor(red: 0.09, green: 0.09, blue: 0.11, alpha: 1)
let borderColor = CGColor(red: 0.72, green: 0.70, blue: 0.66, alpha: 1)

let colorSpace = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(
    data: nil,
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: width * 4,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else { exit(2) }

ctx.setFillColor(background)
ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

// Subtle page border so the fixture reads as a scanned document.
ctx.setStrokeColor(borderColor)
ctx.setLineWidth(2)
ctx.stroke(CGRect(x: 24, y: 24, width: width - 48, height: height - 48))

let text = try String(contentsOfFile: textFile, encoding: .utf8)
let lines = text.components(separatedBy: "\n")
let font = CTFontCreateWithName(fontName as CFString, fontSize, nil)
let margin: CGFloat = 70
var y = CGFloat(height) - 100
let lineHeight = fontSize * 1.6

for line in lines {
    if !line.isEmpty {
        let para = NSMutableParagraphStyle()
        if rtl {
            para.alignment = .right
            para.baseWritingDirection = .rightToLeft
        } else {
            para.alignment = .left
        }
        let attrs: [NSAttributedString.Key: Any] = [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
            NSAttributedString.Key(kCTForegroundColorAttributeName as String): ink,
            .paragraphStyle: para,
        ]
        let attrStr = NSAttributedString(string: line, attributes: attrs)
        let ctLine = CTLineCreateWithAttributedString(attrStr)
        var ascent: CGFloat = 0, descent: CGFloat = 0, leading: CGFloat = 0
        let lineWidth = CGFloat(CTLineGetTypographicBounds(ctLine, &ascent, &descent, &leading))
        let x = rtl ? CGFloat(width) - margin - lineWidth : margin
        ctx.textPosition = CGPoint(x: x, y: y)
        CTLineDraw(ctLine, ctx)
    }
    y -= lineHeight
}

guard let image = ctx.makeImage() else { exit(3) }
let url = URL(fileURLWithPath: outPath) as CFURL
let isJpeg = outPath.lowercased().hasSuffix(".jpg") || outPath.lowercased().hasSuffix(".jpeg")
let type = isJpeg ? UTType.jpeg.identifier : UTType.png.identifier
guard let dest = CGImageDestinationCreateWithURL(url, type as CFString, 1, nil) else { exit(4) }
let props: [CFString: Any] = isJpeg ? [kCGImageDestinationLossyCompressionQuality: 0.82] : [:]
CGImageDestinationAddImage(dest, image, props as CFDictionary)
guard CGImageDestinationFinalize(dest) else { exit(5) }
print("rendered \(outPath)")
