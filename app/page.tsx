"use client";

import { useRef, useState } from "react";
import { fisleriBul } from "@/lib/bul";
import { KATEGORILER, type Kategori } from "@/lib/coz";
import { duzelt, fotografiAc, jpeg, taramaGorunumu } from "@/lib/gorsel";
import { fisiOku } from "@/lib/ocr";
import { excelYap } from "@/lib/excel";
import { pdfYap } from "@/lib/pdf";

type Fis = {
  id: string;
  gorsel: Blob;
  url: string;
  satici: string;
  tarih: string | null;
  belgeNo: string;
  kategori: Kategori;
  tutar: string;
  para: string;
  kontrol: boolean;
};

const metinTutar = (k: number | null) => (k === null ? "" : (k / 100).toFixed(2).replace(".", ","));

// "1.234,50", "1234,5" ve "1234.50" yazımlarını kuruşa çevirir.
function kurus(s: string): number | null {
  const t = s.trim();
  const sade = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, "");
  return /^\d+(\.\d{1,2})?$/.test(sade) ? Math.round(Number(sade) * 100) : null;
}

function para(k: number, birim: string) {
  try {
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency: birim }).format(k / 100);
  } catch {
    return `${(k / 100).toFixed(2)} ${birim}`;
  }
}

const tarihYaz = (t: string | null) => {
  const m = t?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "Tarih yok";
};

export default function Sayfa() {
  const [fisler, setFisler] = useState<Fis[]>([]);
  const [bekleyen, setBekleyen] = useState(0);
  const [uyarilar, setUyarilar] = useState<string[]>([]);
  const [ilerleme, setIlerleme] = useState("");
  const [kopyaDurumu, setKopyaDurumu] = useState("");
  const [hazirlanan, setHazirlanan] = useState<"pdf" | "xlsx" | null>(null);
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);

  async function isle(dosya: File) {
    setIlerleme("Fişler ayrılıyor");
    const foto = await fotografiAc(dosya);
    const yerler = fisleriBul(foto);
    let biten = 0;
    let atlanan = 0;
    setIlerleme(`${yerler.length} fiş okunuyor`);

    const okunan = await Promise.all(
      yerler.map(async (yer): Promise<Fis | null> => {
        const sonuc = await fisiOku(taramaGorunumu(duzelt(foto, yer)));
        biten++;
        setIlerleme(`${yerler.length} fişten ${biten} tanesi okundu`);
        if (!sonuc) {
          atlanan++;
          return null;
        }
        const { tarama, bilgi } = sonuc;
        const gorsel = await jpeg(tarama, 0.85);
        return {
          id: crypto.randomUUID(),
          gorsel,
          url: URL.createObjectURL(gorsel),
          satici: bilgi.satici,
          tarih: bilgi.tarih,
          belgeNo: bilgi.belgeNo,
          kategori: bilgi.kategori,
          tutar: metinTutar(bilgi.kurus),
          para: bilgi.para,
          kontrol: !bilgi.kesin,
        };
      }),
    );
    const iyi = okunan.filter((f) => f !== null);
    setFisler((o) => [...o, ...iyi]);
    if (!iyi.length)
      throw new Error("Bu fotoğrafta okunabilen fiş bulunamadı. Koyu bir zeminde, daha yakından çekin.");
    if (atlanan) throw new Error(`${atlanan} parça okunamadığı için atlandı. Eksik fiş varsa onu ayrıca çekin.`);
  }

  async function ekle(dosyalar: File[]) {
    if (!dosyalar.length) return;
    setUyarilar([]);
    setBekleyen((n) => n + dosyalar.length);
    for (const d of dosyalar) {
      try {
        await isle(d);
      } catch (e) {
        console.error(e);
        setUyarilar((u) => [...u, e instanceof Error ? e.message : "Fotoğraf işlenemedi."]);
      }
      setBekleyen((n) => n - 1);
    }
  }

  function secildi(e: React.ChangeEvent<HTMLInputElement>) {
    const dosyalar = [...(e.target.files ?? [])];
    e.target.value = "";
    void ekle(dosyalar);
  }

  const degistir = (id: string, yeni: Partial<Fis>) =>
    setFisler((o) => o.map((f) => (f.id === id ? { ...f, ...yeni } : f)));

  function sil(f: Fis) {
    URL.revokeObjectURL(f.url);
    setFisler((o) => o.filter((x) => x.id !== f.id));
  }

  function temizle() {
    if (!window.confirm(`${fisler.length} fişin hepsi silinsin mi? Bu geri alınamaz.`)) return;
    fisler.forEach((f) => URL.revokeObjectURL(f.url));
    setFisler([]);
    setUyarilar([]);
  }

  async function indir(tur: "pdf" | "xlsx") {
    setHazirlanan(tur);
    try {
      const url = URL.createObjectURL(
        tur === "pdf"
          ? await pdfYap(fisler.map((f) => f.gorsel))
          : await excelYap(
              fisler.map((f) => ({
                tarih: f.tarih,
                belgeNo: f.belgeNo.trim(),
                aciklama: [f.satici.trim(), f.kategori === "Diğer" ? "" : f.kategori].filter(Boolean).join(" - "),
                kurus: kurus(f.tutar),
                para: f.para,
              })),
            ),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `${tur === "pdf" ? "fisler" : "masraf-formu"}-${new Date().toLocaleDateString("sv")}.${tur}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setUyarilar([`${tur === "pdf" ? "PDF" : "Excel"} hazırlanamadı, tekrar deneyin.`]);
    } finally {
      setHazirlanan(null);
    }
  }

  const toplamlar = new Map<string, number>();
  const kategoriler = new Map<string, number>();
  let tutarsiz = 0;
  for (const f of fisler) {
    const k = kurus(f.tutar);
    if (k === null) {
      tutarsiz++;
      continue;
    }
    toplamlar.set(f.para, (toplamlar.get(f.para) ?? 0) + k);
    const a = `${f.kategori}|${f.para}`;
    kategoriler.set(a, (kategoriler.get(a) ?? 0) + k);
  }

  // Aynı alışverişin fişi ve kart slibi birlikte çekilince tutar iki kez toplanır.
  const tekrarMi = (f: Fis, i: number) => {
    const k = kurus(f.tutar);
    return (
      k !== null &&
      fisler.slice(0, i).some(
        (o) => kurus(o.tutar) === k && o.para === f.para && (!o.tarih || !f.tarih || o.tarih === f.tarih),
      )
    );
  };

  const toplamMetni = [...toplamlar].map(([b, k]) => para(k, b)).join(" + ") || "Tutar yok";

  function whatsappMetni() {
    const satirlar = fisler.map((f, i) => {
      const k = kurus(f.tutar);
      const ad = f.satici.replace(/[*_~`]/g, "").trim() || "İşyeri okunamadı";
      return `${i + 1}. *${ad}*\n${tarihYaz(f.tarih)} | ${f.kategori} | ${k === null ? "Tutar yok" : para(k, f.para)}`;
    });
    return [
      `*Fiş özeti* (${fisler.length} fiş)`,
      satirlar.join("\n\n"),
      ["*Kategoriler*", ...[...kategoriler].map(([a, k]) => `${a.split("|")[0]}: ${para(k, a.split("|")[1])}`)].join("\n"),
      `*Genel toplam: ${toplamMetni}*` + (tutarsiz ? `\n(${tutarsiz} fişin tutarı yok, toplama katılmadı)` : ""),
    ].join("\n\n");
  }

  async function kopyala() {
    try {
      await navigator.clipboard.writeText(whatsappMetni());
      setKopyaDurumu("Kopyalandı");
    } catch {
      setKopyaDurumu("Kopyalanamadı, metni elle seçin");
    }
    setTimeout(() => setKopyaDurumu(""), 3000);
  }

  return (
    <>
      <main>
        <header>
          <h1>Fiş Tarayıcı</h1>
          <p>Fişleri koyu bir zemine aralıklı dizip tek fotoğrafta çekin. Fotoğraflar cihazınızdan çıkmaz.</p>
        </header>

        <div className="cekim">
          <button className="ana" onClick={() => kamera.current?.click()}>
            Fotoğraf çek
          </button>
          <button onClick={() => galeri.current?.click()}>Galeriden seç</button>
          <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={secildi} />
          <input ref={galeri} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={secildi} />
        </div>

        <div aria-live="polite">
          {bekleyen > 0 && (
            <p className="durum">
              <span className="donen" /> {ilerleme}
              {bekleyen > 1 ? ` (${bekleyen} fotoğraf kaldı)` : ""}
            </p>
          )}
          {uyarilar.map((u, i) => (
            <p key={i} className="uyari">
              {u}
            </p>
          ))}
        </div>

        {fisler.length > 0 && (
          <div className="baslik">
            <h2>{fisler.length} fiş</h2>
            <button className="sil" onClick={temizle} disabled={bekleyen > 0}>
              Tümünü temizle
            </button>
          </div>
        )}

        <ul className="liste">
          {fisler.map((f, i) => (
            <li key={f.id}>
              <a href={f.url} target="_blank" rel="noreferrer" aria-label="Taramayı büyüt">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={`${f.satici || "Fiş"} taraması`} />
              </a>
              <div className="bilgi">
                <div className="ust">
                  <input
                    className="ad"
                    aria-label="İşyeri"
                    placeholder="İşyeri okunamadı"
                    value={f.satici}
                    onChange={(e) => degistir(f.id, { satici: e.target.value })}
                  />
                  <button className="sil" onClick={() => sil(f)} aria-label={`${f.satici || "Fişi"} sil`}>
                    Sil
                  </button>
                </div>
                <div className="alanlar tarihNo">
                  <input
                    type="date"
                    aria-label="Tarih"
                    value={f.tarih ?? ""}
                    onChange={(e) => degistir(f.id, { tarih: e.target.value || null })}
                  />
                  <input
                    aria-label="Fiş no"
                    inputMode="numeric"
                    placeholder="Fiş no"
                    value={f.belgeNo}
                    onChange={(e) => degistir(f.id, { belgeNo: e.target.value })}
                  />
                </div>
                <div className="alanlar">
                  <select
                    aria-label="Kategori"
                    value={f.kategori}
                    onChange={(e) => degistir(f.id, { kategori: e.target.value as Kategori })}
                  >
                    {KATEGORILER.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <label className="tutar">
                    <input
                      aria-label="Tutar"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={f.tutar}
                      aria-invalid={kurus(f.tutar) === null}
                      onChange={(e) => degistir(f.id, { tutar: e.target.value, kontrol: false })}
                    />
                    <span>{f.para}</span>
                  </label>
                </div>
                {f.kontrol && <span className="kontrol">Tutar doğrulanamadı, kontrol edin.</span>}
                {tekrarMi(f, i) && (
                  <span className="kontrol">Bu tutar yukarıda da var. Aynı alışverişin slibiyse silin.</span>
                )}
              </div>
            </li>
          ))}
        </ul>

        {fisler.length > 0 && (
          <section className="mesaj">
            <h2>WhatsApp mesajı</h2>
            <pre>{whatsappMetni()}</pre>
            <button onClick={kopyala} disabled={bekleyen > 0} aria-live="polite">
              {kopyaDurumu || "WhatsApp mesajını kopyala"}
            </button>
          </section>
        )}

        <p className="kunye">
          Yapan:{" "}
          <a href="https://github.com/ulascan54" target="_blank" rel="noreferrer">
            Ulaş Can Demirbağ
          </a>
          <a href="https://github.com/ulascan54/fis-tarayici" target="_blank" rel="noreferrer">
            GitHub&apos;da yıldız ver ★
          </a>
        </p>
      </main>

      {fisler.length > 0 && (
        <footer>
          <div className="ic">
            <div className="kategoriler">
              {[...kategoriler].map(([a, k]) => {
                const [ad, birim] = a.split("|");
                return (
                  <span key={a}>
                    {ad} <b>{para(k, birim)}</b>
                  </span>
                );
              })}
            </div>
            <div className="alt">
              <div>
                <small>
                  {fisler.length} fiş{tutarsiz ? `, ${tutarsiz} tanesinin tutarı yok` : ""}
                </small>
                <strong className="toplam">
                  {toplamMetni}
                </strong>
              </div>
              <div className="indir">
                <button onClick={() => indir("xlsx")} disabled={hazirlanan !== null || bekleyen > 0}>
                  {hazirlanan === "xlsx" ? "Hazırlanıyor" : "Excel indir"}
                </button>
                <button className="ana" onClick={() => indir("pdf")} disabled={hazirlanan !== null || bekleyen > 0}>
                  {hazirlanan === "pdf" ? "Hazırlanıyor" : "PDF indir"}
                </button>
              </div>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
