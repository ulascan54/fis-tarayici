import type { Nokta, OkunanFis } from "./fis";

const MAX_KENAR = 2576;
const MAX_TOKEN = 4784;

// Modelin görseli küçültmeden işlediği en büyük boyut. Aynı boyutta gönderince
// dönen köşe koordinatları doğrudan bu görsele karşılık gelir.
export function modelBoyutu(w: number, h: number): [number, number] {
  const sigar = (a: number, b: number) => {
    const x = Math.ceil(a / 28);
    const y = Math.ceil(b / 28);
    return x * 28 <= MAX_KENAR && y * 28 <= MAX_KENAR && x * y <= MAX_TOKEN;
  };
  if (sigar(w, h)) return [w, h];
  if (h > w) {
    const [b, a] = modelBoyutu(h, w);
    return [a, b];
  }
  const oran = w / h;
  let lo = 1;
  let hi = w;
  while (lo + 1 < hi) {
    const orta = (lo + hi) >> 1;
    if (sigar(orta, Math.max(Math.round(orta / oran), 1))) lo = orta;
    else hi = orta;
  }
  return [lo, Math.max(Math.round(lo / oran), 1)];
}

export function tuval(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d", { willReadFrequently: true })! };
}

export const jpeg = (c: HTMLCanvasElement, kalite: number) =>
  new Promise<Blob>((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(new Error("Görsel hazırlanamadı."))), "image/jpeg", kalite),
  );

export function kucult(kaynak: HTMLCanvasElement) {
  const [w, h] = modelBoyutu(kaynak.width, kaynak.height);
  const { c, ctx } = tuval(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(kaynak, 0, 0, w, h);
  return c;
}

async function resmiYukle(b: Blob) {
  const url = URL.createObjectURL(b);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    return { img, url };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

// Safari HEIC'i kendisi açar. Açamayan tarayıcılarda dönüştürücü ancak o zaman indirilir.
async function heicCevir(dosya: File) {
  const { heicTo } = await import("heic-to");
  return resmiYukle(await heicTo({ blob: dosya, type: "image/jpeg", quality: 0.95 }));
}

export async function fotografiAc(dosya: File) {
  const { img, url } = await resmiYukle(dosya)
    .catch(() => heicCevir(dosya))
    .catch(() => {
      throw new Error("Bu dosya açılamadı. Başka bir fotoğraf deneyin.");
    });
  try {
    // iOS tuval sınırı 16,7 MP; 4000 px kenar 12 MP telefon fotoğrafını korur.
    const oran = Math.min(1, 4000 / Math.max(img.naturalWidth, img.naturalHeight));
    const { c, ctx } = tuval(
      Math.round(img.naturalWidth * oran),
      Math.round(img.naturalHeight * oran),
    );
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const uzaklik = (a: Nokta, b: Nokta) => Math.hypot(a.x - b.x, a.y - b.y);

// Eğik duran fişi dört köşesinden düz bir dikdörtgene açar.
export function duzelt(kaynak: HTMLCanvasElement, koseler: OkunanFis["koseler"], olcek: number) {
  const ham = [koseler.sol_ust, koseler.sag_ust, koseler.sag_alt, koseler.sol_alt];
  const mx = ham.reduce((t, p) => t + p.x, 0) / 4;
  const my = ham.reduce((t, p) => t + p.y, 0) / 4;
  // Köşe tahmini birkaç piksel içeride kalırsa yazı kesilmesin diye %2 pay.
  const [a, b, c, d] = ham.map((p) => ({
    x: (mx + (p.x - mx) * 1.02) * olcek,
    y: (my + (p.y - my) * 1.02) * olcek,
  }));
  const gw = Math.max(uzaklik(a, b), uzaklik(d, c));
  const gh = Math.max(uzaklik(a, d), uzaklik(b, c));
  if (!(gw >= 20 && gh >= 20)) throw new Error("Fişin kenarları bulunamadı.");
  const k = Math.min(1, 2400 / Math.max(gw, gh));
  const w = Math.round(gw * k);
  const h = Math.round(gh * k);

  // Birim kareden dörtgene perspektif dönüşümü.
  const sx = a.x - b.x + c.x - d.x;
  const sy = a.y - b.y + c.y - d.y;
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1) throw new Error("Fişin kenarları bulunamadı.");
  const g = (sx * dy2 - dx2 * sy) / det;
  const q = (dx1 * sy - sx * dy1) / det;
  const m = [b.x - a.x + g * b.x, d.x - a.x + q * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + q * d.y, a.y];

  // Yalnızca fişin kapladığı alanı oku; bütün fotoğrafı belleğe almak telefonda pahalı.
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x, d.x)));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y, d.y)));
  const x1 = Math.min(kaynak.width, Math.ceil(Math.max(a.x, b.x, c.x, d.x)) + 1);
  const y1 = Math.min(kaynak.height, Math.ceil(Math.max(a.y, b.y, c.y, d.y)) + 1);
  const kw = x1 - x0;
  const kh = y1 - y0;
  if (kw < 2 || kh < 2) throw new Error("Fişin kenarları bulunamadı.");
  const src = kaynak.getContext("2d")!.getImageData(x0, y0, kw, kh).data;

  const { c: hedef, ctx } = tuval(w, h);
  const cikti = ctx.createImageData(w, h);
  const out = cikti.data;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const z = g * u + q * v + 1;
      const px = Math.min(kw - 1.001, Math.max(0, (m[0] * u + m[1] * v + m[2]) / z - x0 - 0.5));
      const py = Math.min(kh - 1.001, Math.max(0, (m[3] * u + m[4] * v + m[5]) / z - y0 - 0.5));
      const ix = px | 0;
      const iy = py | 0;
      const fx = px - ix;
      const fy = py - iy;
      const i = (iy * kw + ix) * 4;
      const o = (y * w + x) * 4;
      for (let n = 0; n < 3; n++)
        out[o + n] =
          (src[i + n] * (1 - fx) + src[i + 4 + n] * fx) * (1 - fy) +
          (src[i + kw * 4 + n] * (1 - fx) + src[i + kw * 4 + 4 + n] * fx) * fy;
      out[o + 3] = 255;
    }
  }
  ctx.putImageData(cikti, 0, 0);
  return hedef;
}

// Gölgeyi silip kâğıdı beyazlatır: her bölgenin kâğıt parlaklığını bulup ona böler.
export function taramaGorunumu(kaynak: HTMLCanvasElement) {
  const { width: w, height: h } = kaynak;
  const { c, ctx } = tuval(w, h);
  ctx.drawImage(kaynak, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const gri = new Uint8ClampedArray(w * h);
  for (let i = 0; i < gri.length; i++)
    gri[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];

  const kare = Math.max(16, Math.round(Math.min(w, h) / 12));
  const gx = Math.ceil(w / kare);
  const gy = Math.ceil(h / kare);
  const kagit = new Float32Array(gx * gy);
  for (let ty = 0; ty < gy; ty++)
    for (let tx = 0; tx < gx; tx++) {
      const hist = new Uint32Array(256);
      let adet = 0;
      for (let y = ty * kare; y < Math.min(h, (ty + 1) * kare); y++)
        for (let x = tx * kare; x < Math.min(w, (tx + 1) * kare); x++) {
          hist[gri[y * w + x]]++;
          adet++;
        }
      let kalan = adet * 0.15;
      let v = 255;
      while (v > 0 && (kalan -= hist[v]) > 0) v--;
      kagit[ty * gx + tx] = Math.max(v, 60);
    }

  for (let y = 0; y < h; y++) {
    const fy = Math.min(gy - 1, Math.max(0, (y + 0.5) / kare - 0.5));
    const iy = Math.floor(fy);
    const iy2 = Math.min(gy - 1, iy + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.min(gx - 1, Math.max(0, (x + 0.5) / kare - 0.5));
      const ix = Math.floor(fx);
      const ix2 = Math.min(gx - 1, ix + 1);
      const ust = kagit[iy * gx + ix] * (1 - fx + ix) + kagit[iy * gx + ix2] * (fx - ix);
      const alt = kagit[iy2 * gx + ix] * (1 - fx + ix) + kagit[iy2 * gx + ix2] * (fx - ix);
      const oran = gri[y * w + x] / (ust * (1 - fy + iy) + alt * (fy - iy));
      const p = y * w + x;
      const deger = Math.max(0, Math.min(1, (oran - 0.25) / 0.65)) * 255;
      d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = deger;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
