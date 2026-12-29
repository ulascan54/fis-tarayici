// Metin okuyucunun dosyalarını sitenin kendisinden sunmak için public/ocr altına kopyalar.
import { cpSync, mkdirSync, rmSync } from "node:fs";

const hedef = new URL("../public/ocr/", import.meta.url);
const nm = new URL("../node_modules/", import.meta.url);
rmSync(hedef, { recursive: true, force: true });
mkdirSync(hedef, { recursive: true });
const kopyala = (yol) => cpSync(new URL(yol, nm), new URL(yol.split("/").pop(), hedef));
kopyala("tesseract.js/dist/worker.min.js");
for (const s of ["", "-simd", "-relaxedsimd"]) kopyala(`tesseract.js-core/tesseract-core${s}-lstm.wasm.js`);
kopyala("@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz");
