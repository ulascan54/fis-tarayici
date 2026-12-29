import { boyutlandir, type Dortgen, type Nokta } from "./gorsel";

const KENAR = 800;
const SEVIYE = 24;

type Bolge = { koseler: Dortgen; doluluk: number };

const capraz = (o: Nokta, a: Nokta, b: Nokta) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function disbukey(p: Nokta[]) {
  p.sort((a, b) => a.x - b.x || a.y - b.y);
  const yari = (dizi: Nokta[]) => {
    const h: Nokta[] = [];
    for (const n of dizi) {
      while (h.length > 1 && capraz(h[h.length - 2], h[h.length - 1], n) <= 0) h.pop();
      h.push(n);
    }
    h.pop();
    return h;
  };
  return [...yari(p), ...yari([...p].reverse())];
}

function alan(p: Nokta[]) {
  let t = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    t += p[i].x * q.y - q.x * p[i].y;
  }
  return Math.abs(t) / 2;
}

// Noktaları saran en küçük (eğik olabilen) dikdörtgen.
function enKucukDikdortgen(h: Nokta[]) {
  let en = { alan: Infinity, koseler: null as Dortgen | null, w: 0, h: 0 };
  for (let i = 0; i < h.length; i++) {
    const q = h[(i + 1) % h.length];
    const boy = Math.hypot(q.x - h[i].x, q.y - h[i].y);
    if (boy < 1e-6) continue;
    const ux = (q.x - h[i].x) / boy;
    const uy = (q.y - h[i].y) / boy;
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of h) {
      const a = p.x * ux + p.y * uy;
      const b = -p.x * uy + p.y * ux;
      a0 = Math.min(a0, a);
      a1 = Math.max(a1, a);
      b0 = Math.min(b0, b);
      b1 = Math.max(b1, b);
    }
    const A = (a1 - a0) * (b1 - b0);
    if (A < en.alan) {
      const n = (a: number, b: number) => ({ x: a * ux - b * uy, y: a * uy + b * ux });
      en = {
        alan: A,
        koseler: [n(a0, b0), n(a1, b0), n(a1, b1), n(a0, b1)],
        w: a1 - a0,
        h: b1 - b0,
      };
    }
  }
  return en;
}

// İki yol birlikte çalışır. Önce zeminden açık ve renksiz kâğıtlar aranır: eşik kademe kademe
// yükseltilir ve dört kenarında da gerçek bir parlaklık sınırı olan dikdörtgenler seçilir.
// Sonra bunların kaçırdığı yazı kümeleri eklenir; beyaz masadaki fiş ancak böyle bulunur.
export function bolgeler(d: Uint8ClampedArray, w: number, h: number): Bolge[] {
  const ham = new Float32Array(w * h);
  for (let i = 0; i < ham.length; i++) {
    const [r, g, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    ham[i] = 0.299 * r + 0.587 * g + 0.114 * b - 0.8 * (Math.max(r, g, b) - Math.min(r, g, b));
  }
  const puan = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let t = 0;
      let n = 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
          t += ham[yy * w + xx];
          n++;
        }
      puan[y * w + x] = t / n;
    }

  const sirali = Float32Array.from(puan).sort();
  const alt = sirali[Math.floor(sirali.length * 0.05)];
  const ust = sirali[Math.floor(sirali.length * 0.98)];
  const enAz = w * h * 0.006;
  const damga = new Int32Array(w * h);
  let sayac = 0;

  function parcalar(pikseller: Int32Array, esik: number) {
    const uygun = ++sayac;
    for (const p of pikseller) if (puan[p] > esik) damga[p] = uygun;
    const sonuc: Int32Array<ArrayBuffer>[] = [];
    const yigin = new Int32Array(pikseller.length);
    const gez = ++sayac;
    for (const bas of pikseller) {
      if (damga[bas] !== uygun) continue;
      let n = 0;
      yigin[n++] = bas;
      damga[bas] = gez;
      for (let i = 0; i < n; i++) {
        const p = yigin[i];
        const x = p % w;
        if (x > 0 && damga[p - 1] === uygun) damga[(yigin[n++] = p - 1)] = gez;
        if (x < w - 1 && damga[p + 1] === uygun) damga[(yigin[n++] = p + 1)] = gez;
        if (p >= w && damga[p - w] === uygun) damga[(yigin[n++] = p - w)] = gez;
        if (p < w * (h - 1) && damga[p + w] === uygun) damga[(yigin[n++] = p + w)] = gez;
      }
      if (n >= enAz) sonuc.push(yigin.slice(0, n));
    }
    return sonuc;
  }

  function sar(pikseller: ArrayLike<number>) {
    const sol = new Map<number, number>();
    const sag = new Map<number, number>();
    for (let i = 0; i < pikseller.length; i++) {
      const y = (pikseller[i] / w) | 0;
      const x = pikseller[i] - y * w;
      if (x < (sol.get(y) ?? Infinity)) sol.set(y, x);
      if (x > (sag.get(y) ?? -1)) sag.set(y, x);
    }
    const uclar: Nokta[] = [];
    for (const [y, x] of sol) uclar.push({ x, y }, { x, y: y + 1 });
    for (const [y, x] of sag) uclar.push({ x: x + 1, y }, { x: x + 1, y: y + 1 });
    const zarf = disbukey(uclar);
    const r = enKucukDikdortgen(zarf);
    if (!r.koseler || Math.min(r.w, r.h) < KENAR * 0.05) return null;
    return { koseler: r.koseler, doluluk: alan(zarf) / r.alan };
  }

  // Parçanın yazı deliklerini doldurur, ince bağlantılarını koparır (kâğıda değen desen, birbirine
  // değen fişler) ve kalan her gövdeyi kendi kenarı boyunca, dışındaki zeminle karşılaştırır.
  function kagitlar(pikseller: Int32Array) {
    const PAY = 8;
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (const p of pikseller) {
      const y = (p / w) | 0;
      const x = p - y * w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const [ox, oy] = [x0 - PAY, y0 - PAY];
    const [bw, bh] = [x1 - x0 + 1 + 2 * PAY, y1 - y0 + 1 + 2 * PAY];
    const maske = new Float32Array(bw * bh);
    for (const p of pikseller) maske[(((p / w) | 0) - oy) * bw + (p % w) - ox] = 1;

    const dis = new Uint8Array(bw * bh);
    const yigin = [0];
    dis[0] = 1;
    while (yigin.length) {
      const p = yigin.pop()!;
      const x = p % bw;
      for (const q of [x > 0 ? p - 1 : -1, x < bw - 1 ? p + 1 : -1, p - bw, p + bw])
        if (q >= 0 && q < dis.length && !dis[q] && !maske[q]) {
          dis[q] = 1;
          yigin.push(q);
        }
    }
    for (let i = 0; i < maske.length; i++) maske[i] = dis[i] ? 0 : 1;

    const cekirdek = kayanUc(maske, bw, bh, PAY, false);
    const sonuc: (Bolge & { fark: number; pikseller: number[] })[] = [];
    for (let bas = 0; bas < cekirdek.length; bas++) {
      if (cekirdek[bas] !== 1) continue;
      const govde = new Float32Array(bw * bh);
      const sira = [bas];
      cekirdek[bas] = 0;
      while (sira.length) {
        const p = sira.pop()!;
        govde[p] = 1;
        for (const q of [p - 1, p + 1, p - bw, p + bw])
          if (cekirdek[q] === 1) {
            cekirdek[q] = 0;
            sira.push(q);
          }
      }
      const acik = kayanUc(govde, bw, bh, PAY, true);
      const ic: number[] = [];
      for (let i = 0; i < acik.length; i++)
        if (acik[i] && maske[i]) ic.push((((i / bw) | 0) + oy) * w + (i % bw) + ox);
      if (ic.length < enAz) continue;
      // Masa ve zemin parçaları fotoğrafın kenarı boyunca uzanır.
      const cerceve = ic.filter((p) => p < w || p >= w * (h - 1) || p % w === 0 || p % w === w - 1).length;
      if (cerceve > 1.2 * Math.sqrt(ic.length)) continue;
      const b = sar(ic);
      if (!b || b.doluluk < 0.72 || ic.length / alan(b.koseler) < 0.68) continue;
      const fark = kenarFarki(acik, bw, bh, ox, oy, b.koseler);
      if (fark >= 10) sonuc.push({ ...b, fark, pikseller: ic });
    }
    return sonuc;
  }

  // Dört yanın en zayıfında, kenarın hemen içi ile hemen dışı arasındaki parlaklık farkı.
  function kenarFarki(govde: Float32Array, bw: number, bh: number, ox: number, oy: number, k: Dortgen) {
    const icYan: number[][] = [[], [], [], []];
    const disYan: number[][] = [[], [], [], []];
    const dar = kayanUc(govde, bw, bh, 5, false);
    const icKenar = kayanUc(govde, bw, bh, 1, false);
    const genis = kayanUc(govde, bw, bh, 6, true);
    const disKenar = kayanUc(govde, bw, bh, 2, true);
    const boylar = k.map((p, i) => Math.hypot(k[(i + 1) % 4].x - p.x, k[(i + 1) % 4].y - p.y));
    for (let i = 0; i < govde.length; i++) {
      const icte = icKenar[i] && !dar[i];
      if (!icte && !(genis[i] && !disKenar[i])) continue;
      const n = { x: (i % bw) + ox, y: ((i / bw) | 0) + oy };
      if (n.x < 0 || n.y < 0 || n.x >= w || n.y >= h) continue;
      let yan = 0;
      let en = Infinity;
      for (let j = 0; j < 4; j++) {
        const u = Math.abs(capraz(k[j], k[(j + 1) % 4], n)) / boylar[j];
        if (u < en) [en, yan] = [u, j];
      }
      (icte ? icYan : disYan)[yan].push(puan[n.y * w + n.x]);
    }
    const dilim = (a: number[], q: number) => a.sort((x, y) => x - y)[Math.floor(a.length * q)];
    let en = Infinity;
    for (let j = 0; j < 4; j++)
      if (icYan[j].length > 20 && disYan[j].length > 20) en = Math.min(en, dilim(icYan[j], 0.5) - dilim(disYan[j], 0.6));
    return en === Infinity ? 0 : en;
  }

  const adaylar: (Bolge & { not: number; pikseller: number[] })[] = [];
  let katman = [Int32Array.from({ length: w * h }, (_, i) => i)];
  for (let sv = 1; sv <= SEVIYE && katman.length; sv++) {
    const esik = alt + ((ust - alt) * sv) / (SEVIYE + 1);
    katman = katman.flatMap((p) => parcalar(p, esik));
    for (const parca of katman) {
      if (parca.length > w * h * 0.6) continue;
      for (const k of kagitlar(parca))
        adaylar.push({ ...k, not: Math.min(k.fark, 45) / 45 + k.doluluk + k.pikseller.length / (w * h) / 2 });
    }
  }
  adaylar.sort((a, b) => b.not - a.not);
  const dolu = new Uint8Array(w * h);
  const secilen: Bolge[] = [];
  for (const a of adaylar) {
    let cakisan = 0;
    for (const p of a.pikseller) cakisan += dolu[p];
    if (cakisan / a.pikseller.length > 0.15) continue;
    if (secilen.some((b) => icinde(a.koseler, orta(b.koseler)))) continue;
    boya(dolu, a.koseler, w, h);
    secilen.push(a);
  }

  // Yazı: çevresindeki kâğıda göre belirgin koyu, ince lekeler.
  const tepe = kayanUc(kayanUc(puan, w, h, 5, true), w, h, 5, false);
  const yazi = new Uint8Array(w * h);
  for (let i = 0; i < yazi.length; i++) yazi[i] = !dolu[i] && tepe[i] > 70 && puan[i] < tepe[i] * 0.86 ? 1 : 0;
  const genis = kayanUc(Float32Array.from(yazi), w, h, 14, true);
  const yaziPikselleri: number[] = [];
  for (let i = 0; i < genis.length; i++) if (genis[i]) yaziPikselleri.push(i);
  const parlaklik = puan.slice();
  puan.set(genis);
  for (const kume of parcalar(Int32Array.from(yaziPikselleri), 0.5)) {
    const harfler = kume.filter((p) => yazi[p]);
    const b = sar(harfler);
    if (!b || harfler.length < w * h * 0.0008) continue;
    const yogunluk = harfler.length / alan(b.koseler);
    if (yogunluk < 0.03 || yogunluk > 0.45) continue;
    // Koyu zemindeki açık renk logo da yazıya benzer; fişte ise alanın çoğu açık renk kâğıttır.
    const zemin = harfler.map((p) => tepe[p]).sort()[harfler.length >> 1];
    const alanPikselleri = new Uint8Array(w * h);
    boya(alanPikselleri, b.koseler, w, h);
    let [acik, toplam, cakisan] = [0, 0, 0];
    for (let i = 0; i < alanPikselleri.length; i++)
      if (alanPikselleri[i]) {
        toplam++;
        if (parlaklik[i] > zemin * 0.8) acik++;
        cakisan += dolu[i];
      }
    if (acik / toplam < 0.55 || cakisan / toplam > 0.1) continue;
    secilen.push({ ...b, koseler: buyut(b.koseler, 10) });
  }
  return secilen;
}

const orta = (q: Dortgen) => ({ x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 });

function icinde(q: Dortgen, n: Nokta) {
  const isaret = q.map((p, i) => Math.sign(capraz(p, q[(i + 1) % 4], n)));
  return isaret.every((i) => i >= 0) || isaret.every((i) => i <= 0);
}

function boya(hedef: Uint8Array, q: Dortgen, w: number, h: number) {
  const xs = q.map((p) => p.x);
  const ys = q.map((p) => p.y);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.max(...ys)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(w, Math.max(...xs)); x++)
      if (icinde(q, { x, y })) hedef[y * w + x] = 1;
}

function buyut(q: Dortgen, pay: number) {
  return q.map((p, i) => {
    const [o, s] = [q[(i + 3) % 4], q[(i + 1) % 4]];
    const [a, b] = [Math.hypot(p.x - o.x, p.y - o.y) || 1, Math.hypot(p.x - s.x, p.y - s.y) || 1];
    return {
      x: p.x + (pay * (p.x - o.x)) / a + (pay * (p.x - s.x)) / b,
      y: p.y + (pay * (p.y - o.y)) / a + (pay * (p.y - s.y)) / b,
    };
  }) as Dortgen;
}

// Kare pencerede en büyük (ya da en küçük) değer; satır ve sütun ayrı ayrı. Her çizgi pencere
// boyunda bloklara bölünür, böylece süre pencerenin büyüklüğünden etkilenmez (van Herk).
function kayanUc(kaynak: Float32Array, w: number, h: number, r: number, buyuk: boolean) {
  const isaret = buyuk ? 1 : -1;
  const pencere = 2 * r + 1;
  const son = new Float32Array(w * h);
  const uzun = Math.max(w, h) + 2 * r;
  const dizi = new Float32Array(uzun);
  const ileri = new Float32Array(uzun);
  const geri = new Float32Array(uzun);
  const cizgi = (kay: Float32Array, bas: number, adim: number, n: number) => {
    const m = n + 2 * r;
    dizi.fill(-Infinity, 0, m);
    for (let i = 0; i < n; i++) dizi[i + r] = isaret * kay[bas + i * adim];
    for (let i = 0; i < m; i++) ileri[i] = i % pencere ? Math.max(ileri[i - 1], dizi[i]) : dizi[i];
    for (let i = m - 1; i >= 0; i--)
      geri[i] = i === m - 1 || i % pencere === pencere - 1 ? dizi[i] : Math.max(geri[i + 1], dizi[i]);
    for (let i = 0; i < n; i++) son[bas + i * adim] = isaret * Math.max(geri[i], ileri[i + 2 * r]);
  };
  for (let y = 0; y < h; y++) cizgi(kaynak, y * w, 1, w);
  for (let x = 0; x < w; x++) cizgi(son, x, w, h);
  return son;
}

export function fisleriBul(foto: HTMLCanvasElement): Dortgen[] {
  const oran = Math.min(1, KENAR / Math.max(foto.width, foto.height));
  const k = boyutlandir(foto, oran);
  const bulunan = bolgeler(k.getContext("2d")!.getImageData(0, 0, k.width, k.height).data, k.width, k.height);
  if (!bulunan.length) {
    // Zeminden ayrılan kâğıt yoksa fotoğraf tek bir fişi tam kaplıyor say.
    const { width: W, height: H } = foto;
    return [[{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]];
  }

  const dortgenler = bulunan.map(({ koseler }) => {
    const p = koseler.map((n) => ({ x: n.x / oran, y: n.y / oran }));
    // Sol üstten başlat ki düz duran fiş dönmeden çıksın.
    let bas = 0;
    for (let i = 1; i < 4; i++) if (p[i].x + p[i].y < p[bas].x + p[bas].y) bas = i;
    return [0, 1, 2, 3].map((i) => p[(bas + i) % 4]) as Dortgen;
  });

  // Okuma sırası: önce satırlar, satır içinde soldan sağa.
  const kalan = dortgenler.sort((a, b) => orta(a).y - orta(b).y);
  const sonuc: Dortgen[] = [];
  while (kalan.length) {
    const ilk = kalan[0];
    const sinir = orta(ilk).y + (Math.max(...ilk.map((n) => n.y)) - Math.min(...ilk.map((n) => n.y))) / 2;
    const satir = kalan.filter((q) => orta(q).y < sinir);
    kalan.splice(0, satir.length);
    sonuc.push(...satir.sort((a, b) => orta(a).x - orta(b).x));
  }
  return sonuc;
}
