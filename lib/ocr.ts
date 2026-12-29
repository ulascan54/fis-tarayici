import { createScheduler, createWorker, PSM, type Scheduler } from "tesseract.js";
import { fisiCoz, type FisBilgisi, type Satir } from "./coz";
import { boyutlandir, dondur, egriligiAl } from "./gorsel";

let hazir: Promise<Scheduler> | null = null;

// Okuyucu ilk fotoğrafta bir kez yüklenir (yaklaşık 6 MB), sonra bellekte kalır.
function okuyucu() {
  return (hazir ??= (async () => {
    const zamanlayici = createScheduler();
    const adet = (navigator.hardwareConcurrency ?? 2) >= 4 ? 2 : 1;
    await Promise.all(
      Array.from({ length: adet }, async () => {
        const isci = await createWorker("tur", 1, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr",
          langPath: "/ocr",
          workerBlobURL: false,
        });
        await isci.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        zamanlayici.addWorker(isci);
      }),
    );
    return zamanlayici;
  })().catch((e) => {
    hazir = null;
    throw e;
  }));
}

// Yazı satırları yatay ve düzken satır toplamları en sert dalgalanır. Her iki eksende
// birkaç derece deneyip hem yazı yönünü hem kalan eğriliği bulur.
function yonBul(kaynak: HTMLCanvasElement) {
  const k = boyutlandir(kaynak, Math.min(1, 600 / Math.max(kaynak.width, kaynak.height)));
  const { width: w, height: h } = k;
  const d = k.getContext("2d")!.getImageData(0, 0, w, h).data;
  const koyular: [number, number, number][] = [];
  for (let y = Math.round(h * 0.06); y < h * 0.94; y++)
    for (let x = Math.round(w * 0.06); x < w * 0.94; x++) {
      const v = 255 - d[(y * w + x) * 4];
      if (v > 90) koyular.push([x - w / 2, y - h / 2, v]);
    }
  const n = Math.ceil(Math.hypot(w, h)) + 2;
  let en = { yatay: true, aci: 0, puan: -1 };
  for (const yatay of [true, false])
    for (let derece = -12; derece <= 12; derece += 0.75) {
      const aci = (derece * Math.PI) / 180;
      const [s, c] = [Math.sin(aci), Math.cos(aci)];
      const izdusum = new Float32Array(n);
      for (const [x, y, v] of koyular) izdusum[Math.round((yatay ? x * s + y * c : x * c - y * s) + n / 2)] += v;
      let t = 0;
      for (let i = 1; i < n; i++) t += (izdusum[i] - izdusum[i - 1]) ** 2;
      const puan = t / (yatay ? w : h);
      if (puan > en.puan) en = { yatay, aci, puan };
    }
  return en;
}

async function oku(tarama: HTMLCanvasElement) {
  const oran = Math.min(1200 / tarama.width, 4500 / tarama.height, 3);
  const { data } = await (await okuyucu()).addJob("recognize", boyutlandir(tarama, oran), {}, { blocks: true, text: false });
  const satirlar: Satir[] = [];
  let puan = 0;
  let harf = 0;
  for (const l of (data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines)) {
    satirlar.push({ metin: l.text.trim(), guven: l.confidence });
    for (const k of l.words) {
      const n = k.text.replace(/[^\p{L}\d]/gu, "").length;
      if (n < 2) continue;
      puan += k.confidence * n;
      harf += n;
    }
  }
  return { satirlar, guven: harf ? puan / harf : 0, harf };
}

export async function fisiOku(
  tarama: HTMLCanvasElement,
): Promise<{ tarama: HTMLCanvasElement; bilgi: FisBilgisi } | null> {
  const yon = yonBul(tarama);
  if (Math.abs(yon.aci) > 0.01) tarama = egriligiAl(tarama, yon.aci);
  const ilk = yon.yatay ? 0 : 1;
  let en: { donus: number; okuma: Awaited<ReturnType<typeof oku>> } | null = null;
  // Önce olası yön ve tersi, ikisi de tutmazsa yan yönler.
  for (const donus of [ilk, ilk + 2, 1 - ilk, 3 - ilk]) {
    const okuma = await oku(dondur(tarama, donus));
    if (!en || okuma.guven > en.okuma.guven) en = { donus, okuma };
    if (en.okuma.guven > 78) break;
    if (donus === ilk + 2 && en.okuma.guven > 55) break;
  }
  // Neredeyse hiç yazı yoksa fiş değildir. Zor okunan fiş ise listede kalır ki PDF'te eksilmesin.
  if (!en || en.okuma.harf < 5) return null;
  return { tarama: dondur(tarama, en.donus), bilgi: fisiCoz(en.okuma.satirlar) };
}
