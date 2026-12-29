import { createScheduler, createWorker, PSM, type Scheduler, type Worker } from "tesseract.js";
import { birlestir, fisiCoz, rakamdanTarih, type FisBilgisi, type Satir } from "./coz";
import { satirlariDuzlestir } from "./duzlestir";
import { boyutlandir, dondur, egriligiAl, tuval } from "./gorsel";

const isciAc = () =>
  createWorker("tur", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
  });

let hazir: Promise<Scheduler> | null = null;
let rakamci: Promise<Worker> | null = null;

// Yalnızca rakam okuyan ikinci okuyucu; ancak tarihi okunamayan bir fiş çıkarsa yüklenir.
function rakamOkuyucu() {
  return (rakamci ??= (async () => {
    const isci = await isciAc();
    await isci.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: "0123456789-./ ",
    });
    return isci;
  })().catch((e) => {
    rakamci = null;
    throw e;
  }));
}

// Okuyucu ilk fotoğrafta bir kez yüklenir (yaklaşık 6 MB), sonra bellekte kalır.
function okuyucu() {
  return (hazir ??= (async () => {
    const zamanlayici = createScheduler();
    const adet = (navigator.hardwareConcurrency ?? 2) >= 4 ? 2 : 1;
    await Promise.all(
      Array.from({ length: adet }, async () => {
        const isci = await isciAc();
        await isci.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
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
      // Harf araları da düzenli boşluk bırakır; onları yumuşatıp yalnızca satır aralarını say.
      const yumusak = izdusum.map((_, i) => izdusum.subarray(Math.max(0, i - 4), i + 5).reduce((a, b) => a + b, 0));
      let t = 0;
      for (let i = 1; i < n; i++) t += Math.abs(yumusak[i] - yumusak[i - 1]) ** 1.3;
      const puan = t * (yatay ? h : w) ** 0.3;
      if (puan > en.puan) en = { yatay, aci, puan };
    }
  return en;
}

// Soluk baskıda kopan harfleri birleştirmek için yazıyı bir piksel kalınlaştırır.
function kalinlastir(kaynak: HTMLCanvasElement) {
  const { c, ctx } = tuval(kaynak.width, kaynak.height);
  ctx.drawImage(kaynak, 0, 0);
  ctx.globalCompositeOperation = "darken";
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) if (x || y) ctx.drawImage(kaynak, x, y);
  return c;
}

async function oku(tarama: HTMLCanvasElement, genislik = 700, kalin = false) {
  const boyutlu = boyutlandir(tarama, Math.min(genislik / tarama.width, 4500 / tarama.height));
  const { data } = await (await okuyucu()).addJob("recognize", kalin ? kalinlastir(boyutlu) : boyutlu, {}, { blocks: true, text: false });
  const satirlar: (Satir & { ust: number; alt: number })[] = [];
  const oran = boyutlu.width / tarama.width;
  let puan = 0;
  let harf = 0;
  for (const l of (data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines)) {
    satirlar.push({ metin: l.text.trim(), guven: l.confidence, ust: l.bbox.y0 / oran, alt: l.bbox.y1 / oran });
    for (const k of l.words) {
      const n = k.text.replace(/[^\p{L}\d]/gu, "").length;
      if (n < 2) continue;
      puan += k.confidence * n;
      harf += n;
    }
  }
  return { satirlar, guven: harf ? puan / harf : 0, harf };
}

// Soluk basılmış tarih satırını tek başına kesip koyulaştırarak yeniden okur.
async function tarihiOku(tarama: HTMLCanvasElement, satirlar: { metin: string; ust: number; alt: number }[]) {
  for (const { metin, ust, alt } of satirlar) {
    const boy = alt - ust;
    if (!/(?<!\d)20[0-4]\d(?!\d)/.test(metin) || boy < 8 || boy > tarama.width * 0.15) continue;
    // Fiş numarası aynı satırın sağında durur; tarih soldadır.
    const [en, pay] = [tarama.width * 0.48, 20];
    const k = 48 / (boy + 4);
    const { c, ctx } = tuval(Math.round(en * k) + 2 * pay, 48 + 2 * pay);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tarama, 0, ust - 2, en, boy + 4, pay, pay, en * k, 48);
    const veri = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < veri.data.length; i += 4)
      veri.data[i] = veri.data[i + 1] = veri.data[i + 2] = 255 * (veri.data[i] / 255) ** 5;
    ctx.putImageData(veri, 0, 0);
    const tarih = rakamdanTarih((await (await rakamOkuyucu()).recognize(c)).data.text);
    if (tarih) return tarih;
  }
  return null;
}

export async function fisiOku(
  tarama: HTMLCanvasElement,
): Promise<{ tarama: HTMLCanvasElement; bilgi: FisBilgisi } | null> {
  const yon = yonBul(tarama);
  if (Math.abs(yon.aci) > 0.01) tarama = egriligiAl(tarama, yon.aci);
  tarama = satirlariDuzlestir(dondur(tarama, yon.yatay ? 0 : 1));
  let en: { donus: number; okuma: Awaited<ReturnType<typeof oku>> } | null = null;
  // Önce düz ve ters, ikisi de tutmazsa yan yönler.
  for (const donus of [0, 2, 1, 3]) {
    const okuma = await oku(dondur(tarama, donus));
    if (!en || okuma.guven > en.okuma.guven) en = { donus, okuma };
    if (en.okuma.guven > 78) break;
    if (donus === 2 && en.okuma.guven > 55) break;
  }
  // Neredeyse hiç yazı yoksa fiş değildir. Zor okunan fiş ise listede kalır ki PDF'te eksilmesin.
  if (!en || en.okuma.harf < 5) return null;
  const duz = dondur(tarama, en.donus);
  const ikinci = await oku(duz, 900, true);
  const bilgi = birlestir(fisiCoz(en.okuma.satirlar), fisiCoz(ikinci.satirlar));
  bilgi.tarih ??= await tarihiOku(duz, [...en.okuma.satirlar, ...ikinci.satirlar]);
  return { tarama: duz, bilgi };
}
