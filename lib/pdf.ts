import { PDFDocument } from "pdf-lib";

const A4 = [595.28, 841.89] as const;
const KENAR = 28;

// Her fiş kendi A4 sayfasında, ortalanmış.
export async function pdfYap(gorseller: Blob[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Fişler");
  for (const g of gorseller) {
    const img = await pdf.embedJpg(await g.arrayBuffer());
    const sayfa = pdf.addPage([...A4]);
    const { width, height } = img.scaleToFit(A4[0] - 2 * KENAR, A4[1] - 2 * KENAR);
    sayfa.drawImage(img, { x: (A4[0] - width) / 2, y: (A4[1] - height) / 2, width, height });
  }
  return new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" });
}
