import { boyutlandir, tuval } from "./gorsel";

const GENISLIK = 600;
const BANT = 6;

// Kâğıt yukarıdan aşağı bantlara ayrılır, her bandın kendi eğrisi vardır: eğim, kavis ve S kıvrımı (kenardaki piksel).
type Egri = Float32Array;

const taban = (u: number) => [u, u * u - 1 / 3, u * u * u - 0.6 * u];

function kayma(e: Egri, u: number, v: number) {
  const b = Math.min(BANT - 1.001, Math.max(0, v * (BANT - 1)));
  const i = Math.floor(b);
  const t = b - i;
  const f = taban(u);
  let d = 0;
  for (let j = 0; j < 3; j++) d += f[j] * (e[i * 3 + j] * (1 - t) + e[(i + 1) * 3 + j] * t);
  return d;
}

// Buruşuk kâğıtta satırlar kıvrılır ve okuyucu "TOPLAM" ile tutarını ayrı satır sanır.
// Satır aralarını en belirgin yapan eğriyi arar, sonra her sütunu o kadar kaydırır.
export function satirlariDuzlestir(kaynak: HTMLCanvasElement) {
  const oran = GENISLIK / kaynak.width;
  const k = boyutlandir(kaynak, oran);
  const { width: w, height: h } = k;
  const d = k.getContext("2d")!.getImageData(0, 0, w, h).data;

  const [xs, ys, us, vs, ks]: number[][] = [[], [], [], [], []];
  for (let y = Math.round(h * 0.03); y < h * 0.97; y++)
    for (let x = Math.round(w * 0.03); x < w * 0.97; x++) {
      const koyu = 255 - d[(y * w + x) * 4];
      if (koyu < 100 || (x + y) % 2) continue;
      xs.push(x);
      ys.push(y);
      us.push((2 * x) / w - 1);
      vs.push(y / h);
      ks.push(koyu / 255);
    }
  if (xs.length < 200) return kaynak;

  const n = h + 160;
  const izdusum = new Float32Array(n);
  const puanla = (e: Egri) => {
    izdusum.fill(0);
    for (let i = 0; i < ys.length; i++) {
      const y = ys[i] + kayma(e, us[i], vs[i]) + 80;
      const a = y | 0;
      if (a < 0 || a + 1 >= n) continue;
      izdusum[a] += ks[i] * (1 - y + a);
      izdusum[a + 1] += ks[i] * (y - a);
    }
    let t = 0;
    for (let i = 2; i < n; i++) t += Math.abs(izdusum[i] - izdusum[i - 2]) ** 1.5;
    // Az kazanç için kâğıdı bükme.
    let ceza = 0;
    for (const v of e) ceza += v * v;
    // Komşu bantlar birbirinden kopmasın.
    for (let i = 3; i < e.length; i++) ceza += 4 * (e[i] - e[i - 3]) ** 2;
    return t * (1 - ceza / 60000);
  };

  const e = new Float32Array(BANT * 3);
  let en = puanla(e);
  const dene = (sira: number[], adim: number) => {
    for (const yon of [adim, -adim])
      for (let tekrar = 0; tekrar < 6; tekrar++) {
        for (const i of sira) e[i] += yon;
        const p = puanla(e);
        if (p <= en) {
          for (const i of sira) e[i] -= yon;
          break;
        }
        en = p;
      }
  };
  for (const adim of [8, 4, 2, 1, 4, 2, 1])
    for (let j = 0; j < 3; j++) {
      dene(Array.from({ length: BANT }, (_, b) => b * 3 + j), adim);
      for (let b = 1; b < BANT; b++) dene(Array.from({ length: BANT - b }, (_, i) => (b + i) * 3 + j), adim);
      for (let b = 0; b < BANT; b++) dene([b * 3 + j], adim);
    }

  const { width: W, height: H } = kaynak;
  const src = kaynak.getContext("2d")!.getImageData(0, 0, W, H).data;
  const { c, ctx } = tuval(W, H);
  const cikti = ctx.createImageData(W, H);
  const out = cikti.data;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sy = y - kayma(e, (2 * x) / W - 1, y / H) / oran;
      const o = (y * W + x) * 4;
      let v = 255;
      if (sy >= 0 && sy < H - 1) {
        const a = sy | 0;
        const p = (a * W + x) * 4;
        v = src[p] * (1 - sy + a) + src[p + W * 4] * (sy - a);
      }
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = 255;
    }
  ctx.putImageData(cikti, 0, 0);
  return c;
}
