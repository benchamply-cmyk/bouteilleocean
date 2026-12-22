// Lit le texte d'une capture, questions d'iOS comprises : une ligne par texte, avec sa position en pour cent. Usage : lire <image.png>
import Foundation
import Vision

let demande = VNRecognizeTextRequest()
demande.recognitionLanguages = ["fr-FR", "en-US"]
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([demande])
for texte in demande.results ?? [] {
  guard let lu = texte.topCandidates(1).first?.string else { continue }
  let b = texte.boundingBox
  print("\(Int(b.midX * 100))%,\(Int((1 - b.midY) * 100))%\t\(lu)")
}
