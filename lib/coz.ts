export const KATEGORILER = [
  "Yiyecek",
  "Ulaşım",
  "Yakıt",
  "Konaklama",
  "Ofis",
  "Teknoloji",
  "Sağlık",
  "Giyim",
  "Ev",
  "Fatura",
  "Diğer",
] as const;
export type Kategori = (typeof KATEGORILER)[number];

export type Satir = { metin: string; guven: number };
export type FisBilgisi = {
  satici: string;
  saticiGuven: number;
  tarih: string | null;
  belgeNo: string;
  kategori: Kategori;
  kurus: number | null;
  para: string;
  kesin: boolean;
};

// Kelime başında aranır; işyeri adındaki eşleşme ürün satırındakinden ağır basar.
const IPUCLARI: [Kategori, string][] = [
  ["Yiyecek", "YIYECEK ICECEK LOUNGE LOKANTA RESTORAN RESTAURANT KAFE CAFE KAHVE COFFEE STARBUCKS BURGER PIZZA KEBAP KEBAB DONER KOFTE PIDE LAHMACUN BOREK SIMIT PASTANE FIRIN EKMEK MARKET SUPERMARKET MIGROS CARREFOUR BIM SOK GIDA MANAV KASAP BUFE CORBA AYRAN CAY SU SUT PEYNIR YOGURT YUMURTA DOMATES MEYVE SEBZE TAVUK TATLI YEMEK CIKOLATA"],
  ["Ulaşım", "TAKSI TAXI OTOPARK PARK OTOBUS BILET SEYAHAT HAVAYOLLARI UCAK TCDD FERIBOT KOPRU HGS OGS UBER VAPUR TURIZM"],
  ["Yakıt", "PETROL AKARYAKIT BENZIN MOTORIN DIZEL KURSUNSUZ LPG OTOGAZ OPET SHELL AYTEMIZ POMPA PLAKA SARJ"],
  ["Konaklama", "OTEL HOTEL PANSIYON HOSTEL KONAKLAMA GECELEME RESORT"],
  ["Ofis", "KIRTASIYE KAGIT KALEM DEFTER DOSYA KARGO FOTOKOPI TONER PTT KITAP"],
  ["Teknoloji", "TEKNOSA MEDIAMARKT VATAN ELEKTRONIK BILGISAYAR TELEFONU KULAKLIK ADAPTOR KABLO LAPTOP"],
  ["Sağlık", "ECZANE HASTANE KLINIK MEDIKAL TIP DIS ILAC VITAMIN TABLET MUAYENE OPTIK"],
  ["Giyim", "GIYIM TEKSTIL AYAKKABI GOMLEK PANTOLON ELBISE KAZAK CEKET TISORT KOTON DEFACTO WAIKIKI ZARA"],
  ["Ev", "MOBILYA HIRDAVAT NALBUR YAPI IKEA KOCTAS BAUHAUS DETERJAN TEMIZLIK AMPUL BOYA ZUCCACIYE"],
  ["Fatura", "ELEKTRIK DOGALGAZ INTERNET TURKCELL VODAFONE TELEKOM ISKI ABONE"],
];

const HARF: Record<string, string> = { Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U", Â: "A", Î: "I", Û: "U" };
const sade = (s: string) => s.toLocaleUpperCase("tr").replace(/[ÇĞİÖŞÜÂÎÛ]/g, (h) => HARF[h]);

function mesafe(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let onceki = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const s = [i];
    for (let j = 1; j <= b.length; j++)
      s[j] = Math.min(onceki[j] + 1, s[j - 1] + 1, onceki[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    onceki = s;
  }
  return onceki[b.length];
}

export function tutarlar(metin: string): number[] {
  // "*1 525,00": soluk baskıda binlik noktası kaybolur, yıldızdan sonraki boşluk binliktir.
  const t = metin.replace(/(?<=[*+«"'“”^.]\s?\d{1,3}) (?=\d{3}\s?[.,]\s?\d{2}(?!\d))/g, "").replace(/(?<=[\d.,])[Oo](?=[\d.,]|\b)/g, "0").replace(/(?<=\d)\s?([.,])\s?(?=\d)/g, "$1");
  return [...t.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{1,6})[.,](\d{2})(?![\d.,]*\d)/g)].map(
    (m) => Number(m[1].replace(/\D/g, "")) * 100 + Number(m[2]),
  );
}

function tarihBul(satirlar: Satir[]) {
  for (const { metin } of satirlar) {
    const m = metin.match(/(?<!\d)(\d{2})\s?[./-]\s?(\d{2})\s?[./-]\s?(20\d{2}|\d{2})(?!\d)/);
    if (!m) continue;
    const [g, a] = [Number(m[1]), Number(m[2])];
    if (g >= 1 && g <= 31 && a >= 1 && a <= 12)
      return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2]}-${m[1]}`;
  }
  return null;
}

function belgeNoBul(satirlar: Satir[]) {
  for (const { metin } of satirlar) {
    const m = sade(metin).match(/\bF[I1L][S5]\s?N[O0U]\s?[:.]?\s*(\d{1,8})\s*$/);
    if (m) return m[1];
  }
  return "";
}

// Tek başına okunan tarih satırı: "2212-2026" gibi, ayraç kaybolsa da sekiz rakam yeter.
export function rakamdanTarih(metin: string) {
  const m = metin.replace(/\D/g, "").match(/^(\d{2})(\d{2})(20\d{2})$/);
  if (!m) return null;
  const tarih = `${m[3]}-${m[2]}-${m[1]}`;
  const t = new Date(`${tarih}T00:00:00Z`);
  const gecerli = !isNaN(+t) && t.toISOString().startsWith(tarih) && +t < Date.now() + 864e5;
  return gecerli ? tarih : null;
}

export function fisiCoz(satirlar: Satir[]): FisBilgisi {
  const s = satirlar.map(({ metin, guven }) => {
    const buyuk = sade(metin);
    return { metin, guven, buyuk, kelimeler: buyuk.split(/[^A-Z0-9]+/).filter(Boolean), tutar: tutarlar(metin) };
  });
  const var_ = (i: number, kelime: string, hata = kelime.length > 5 ? 1 : 0) =>
    s[i].kelimeler.some((k) => mesafe(k.replace(/0/g, "O").replace(/1/g, "I"), kelime) <= hata);
  const kdv = (i: number) => /K[DO0]V|TOPK|MATRAH/.test(s[i].buyuk);
  // Tutar bazen etiketin altındaki satıra düşer.
  const tutari = (i: number) => {
    if (s[i].tutar.length) return { deger: s[i].tutar.at(-1)!, guven: s[i].guven };
    const alt = s[i + 1];
    return alt?.tutar.length === 1 && alt.kelimeler.every((k) => /\d/.test(k) || k.length < 3)
      ? { deger: alt.tutar[0], guven: Math.min(s[i].guven, alt.guven) }
      : null;
  };

  const adaylar: { sira: number; i: number; deger: number; guven: number }[] = [];
  s.forEach((_, i) => {
    if (kdv(i)) return;
    let sira = 0;
    const toplam = var_(i, "TOPLAM");
    if (toplam && (var_(i, "ARA") || var_(i, "INDIRIM"))) return;
    if ((toplam && var_(i, "GENEL", 1)) || var_(i, "ODENECEK") || var_(i, "ODENEN")) sira = 4;
    else if (toplam) sira = 3;
    else if (var_(i, "TOPLAM", 2)) sira = 2;
    else if (var_(i, "TUTAR", 1) || var_(i, "TUTARI", 1)) sira = 1;
    const t = sira ? tutari(i) : null;
    if (t && t.deger > 0) adaylar.push({ sira, i, ...t });
  });
  adaylar.sort((a, b) => b.sira - a.sira || b.deger - a.deger);

  let kurus: number | null = null;
  let kesin = false;
  const secilen = adaylar[0];
  if (secilen) {
    kurus = secilen.deger;
    const baskaSatirda = (k: number) => s.some((x, i) => i !== secilen.i && !kdv(i) && x.tutar.includes(k));
    // Tutarın önündeki "*" bazen 1 ya da 4 okunur: 1619,00 yerine başka satırda 619,00 varsa odur.
    const metinKurus = String(kurus);
    if (/^[14]\d{4,}$/.test(metinKurus) && !baskaSatirda(kurus) && baskaSatirda(Number(metinKurus.slice(1))))
      kurus = Number(metinKurus.slice(1));
    const deger = kurus;
    // Aynı tutar başka satırda da geçiyorsa ya da ürünlerin toplamı tutuyorsa okuma doğrudur.
    const tekrar = baskaSatirda(deger);
    const ilkToplam = Math.min(...adaylar.map((a) => a.i));
    let urunler = 0;
    for (let i = 0; i < ilkToplam; i++) if (!kdv(i) && !var_(i, "TOPLAM")) urunler += s[i].tutar.at(-1) ?? 0;
    kesin = secilen.sira >= 3 && (tekrar || urunler === deger);
  } else {
    const hepsi = s.flatMap((x, i) => (kdv(i) || var_(i, "NAKIT") || var_(i, "PARA") ? [] : x.tutar));
    if (hepsi.length) kurus = Math.max(...hepsi);
  }

  const adSatiri = s.slice(0, 6).find(
    (x) =>
      x.guven > 20 &&
      (x.metin.match(/\p{L}/gu)?.length ?? 0) >= 4 &&
      !/TESEKKUR|HOSGELDIN|BILGI FISI|E-?ARSIV|E-?FATURA|MALI DEGERI|\bMAH|\bCAD|\bVD\b/.test(x.buyuk),
  );
  const satici = adSatiri?.metin.replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, "").trim() ?? "";

  let kategori: Kategori = "Diğer";
  let enIyi = 0;
  const adresHaric = s.filter((x) => !/MAH|CAD|SOK\b|SK\b|BULV|VERGI|V\.D/.test(x.buyuk) || x === adSatiri);
  for (const [k, liste] of IPUCLARI) {
    const ipuclari = liste.split(" ");
    let p = 0;
    for (const x of adresHaric)
      for (const kelime of x.kelimeler)
        if (ipuclari.some((q) => (q.length < 4 ? kelime === q : kelime.startsWith(q))))
          // Yazarkasanın bastığı "YİYECEK" kısmı işyerinin adından daha kesindir.
          p += /^(YIYECEK|ICECEK)$/.test(kelime) ? 6 : x === adSatiri ? 4 : 1;
    if (p > enIyi) [enIyi, kategori] = [p, k];
  }

  const butun = s.map((x) => x.buyuk).join("\n");
  const para = /₺|\bTL\b|\bTRY\b|KDV/.test(butun) ? "TRY" : /€|\bEUR/.test(butun) ? "EUR" : /\$|\bUSD\b/.test(butun) ? "USD" : "TRY";
  return { satici, saticiGuven: satici ? adSatiri!.guven : 0, tarih: tarihBul(satirlar), belgeNo: belgeNoBul(satirlar), kategori, kurus, para, kesin };
}

// Aynı fişin iki ayrı okumasını birleştirir. İki okuma aynı tutarı verirse tutar kesindir.
export function birlestir(a: FisBilgisi, b: FisBilgisi): FisBilgisi {
  const ad = b.saticiGuven > a.saticiGuven ? b : a;
  const tutar = b.kurus !== null && (a.kurus === null || (b.kesin && !a.kesin)) ? b : a;
  return {
    satici: ad.satici,
    saticiGuven: ad.saticiGuven,
    tarih: a.tarih ?? b.tarih,
    // İki okuma çelişiyorsa numara güvenilir değildir, boş kalsın.
    belgeNo: a.belgeNo && b.belgeNo && a.belgeNo !== b.belgeNo ? "" : a.belgeNo || b.belgeNo,
    kategori: a.kategori === "Diğer" ? b.kategori : a.kategori,
    kurus: tutar.kurus,
    para: tutar.para,
    kesin: a.kurus === b.kurus ? a.kurus !== null : a.kesin !== b.kesin,
  };
}
