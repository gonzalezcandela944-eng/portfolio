import Vision
import CoreImage
import Foundation
let a = CommandLine.arguments
let src = CIImage(contentsOf: URL(fileURLWithPath: a[1]), options: [.applyOrientationProperty: true])!
let ctx = CIContext(); let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let h = VNImageRequestHandler(ciImage: src)
let p = VNGeneratePersonSegmentationRequest(); p.qualityLevel = .accurate; p.outputPixelFormat = kCVPixelFormatType_OneComponent8
let f = VNGenerateForegroundInstanceMaskRequest()
try h.perform([p, f])
func save(_ b: CVPixelBuffer, _ o: String) throws {
  var m = CIImage(cvPixelBuffer: b)
  m = m.transformed(by: CGAffineTransform(scaleX: src.extent.width / m.extent.width, y: src.extent.height / m.extent.height))
  try ctx.writePNGRepresentation(of: m, to: URL(fileURLWithPath: o), format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!)
}
if let r = p.results?.first { try save(r.pixelBuffer, a[2] + "-person.png") }
if let r = f.results?.first { try save(try r.generateScaledMaskForImage(forInstances: r.allInstances, from: h), a[2] + "-fg.png") }
