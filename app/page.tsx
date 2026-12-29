"use client";

import { useRef, useState } from "react";
import { KATEGORILER, type Kategori, type OkunanFis, type Yanit } from "@/lib/fis";
import { duzelt, fotografiAc, jpeg, kucult, taramaGorunumu } from "@/lib/gorsel";
import { pdfYap } from "@/lib/pdf";

type Fis = {
  id: string;
  gorsel: Blob;
  url: string;
  satici: string;
  tarih: string | null;
  kategori: Kategori;
  tutar: string;
  para: string;
  kontrol: boolean;
};

class KodGerekli extends Error {}

const metinTutar = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ","));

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

async function oku(tuval: HTMLCanvasElement): Promise<OkunanFis[]> {
  const r = await fetch("/api/oku", {
    method: "POST",
    headers: {
      "content-type": "image/jpeg",
      "x-erisim-kodu": encodeURIComponent(localStorage.getItem("erisim-kodu") ?? ""),
    },
    body: await jpeg(tuval, 0.88),
  });
  const veri = await r.json().catch(() => null);
  if (r.status === 401) throw new KodGerekli();
  if (!r.ok || !veri) throw new Error(veri?.hata ?? "Sunucuya ulaşılamadı, tekrar deneyin.");
  return (veri as Yanit).fisler;
}

export default function Sayfa() {
  const [fisler, setFisler] = useState<Fis[]>([]);
  const [bekleyen, setBekleyen] = useState(0);
  const [uyarilar, setUyarilar] = useState<string[]>([]);
  const [kodIste, setKodIste] = useState<File[] | null>(null);
  const [pdfHazirlaniyor, setPdfHazirlaniyor] = useState(false);
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);

  async function isle(dosya: File) {
    const foto = await fotografiAc(dosya);
    const kucuk = kucult(foto);
    const okunan = await oku(kucuk);
    if (!okunan.length) throw new Error("Bu fotoğrafta fiş bulunamadı.");

    const sonuclar = await Promise.allSettled(
      okunan.map(async (ilk): Promise<Fis> => {
        const duz = duzelt(foto, ilk.koseler, foto.width / kucuk.width);
        let f = ilk;
        // Uzaktan okunmayan tutarı, tam çözünürlüklü kırpılmış fişten bir kez daha oku.
        if (okunan.length > 1 && (!ilk.okunakli || ilk.tutar === null)) {
          const tekrar = await oku(kucult(duz)).catch(() => []);
          if (tekrar.length === 1) f = tekrar[0];
        }
        const gorsel = await jpeg(taramaGorunumu(duz), 0.85);
        return {
          id: crypto.randomUUID(),
          gorsel,
          url: URL.createObjectURL(gorsel),
          satici: f.satici,
          tarih: f.tarih,
          kategori: f.kategori,
          tutar: metinTutar(f.tutar),
          para: f.para_birimi || "TRY",
          kontrol: !f.okunakli || f.tutar === null,
        };
      }),
    );
    const iyi = sonuclar.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
    setFisler((o) => [...o, ...iyi]);
    const eksik = sonuclar.length - iyi.length;
    if (eksik) throw new Error(`${eksik} fiş kırpılamadı. Onları ayrıca çekin.`);
  }

  async function ekle(dosyalar: File[]) {
    if (!dosyalar.length) return;
    setUyarilar([]);
    setBekleyen((n) => n + dosyalar.length);
    const kodsuz: File[] = [];
    for (const d of dosyalar) {
      try {
        await isle(d);
      } catch (e) {
        if (e instanceof KodGerekli) kodsuz.push(d);
        else setUyarilar((u) => [...u, e instanceof Error ? e.message : "Fotoğraf işlenemedi."]);
      }
      setBekleyen((n) => n - 1);
    }
    if (kodsuz.length) setKodIste(kodsuz);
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

  async function indir() {
    setPdfHazirlaniyor(true);
    try {
      const url = URL.createObjectURL(await pdfYap(fisler.map((f) => f.gorsel)));
      const a = document.createElement("a");
      a.href = url;
      a.download = `fisler-${new Date().toLocaleDateString("sv")}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setUyarilar(["PDF hazırlanamadı, tekrar deneyin."]);
    } finally {
      setPdfHazirlaniyor(false);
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

  return (
    <>
      <main>
        <header>
          <h1>Fiş Tarayıcı</h1>
          <p>Fişleri yan yana dizip tek fotoğrafta çekebilirsiniz. Her biri ayrı okunur.</p>
        </header>

        <div className="cekim">
          <button className="ana" onClick={() => kamera.current?.click()}>
            Fotoğraf çek
          </button>
          <button onClick={() => galeri.current?.click()}>Galeriden seç</button>
          <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={secildi} />
          <input ref={galeri} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={secildi} />
        </div>

        {kodIste && (
          <form
            className="kod"
            onSubmit={(e) => {
              e.preventDefault();
              localStorage.setItem("erisim-kodu", String(new FormData(e.currentTarget).get("kod")).trim());
              const d = kodIste;
              setKodIste(null);
              void ekle(d);
            }}
          >
            <label htmlFor="kod">Erişim kodunu girin</label>
            <div>
              <input id="kod" name="kod" type="password" required autoFocus />
              <button className="ana">Devam et</button>
            </div>
          </form>
        )}

        <div aria-live="polite">
          {bekleyen > 0 && (
            <p className="durum">
              <span className="donen" /> Fişler okunuyor{bekleyen > 1 ? ` (${bekleyen} fotoğraf)` : ""}
            </p>
          )}
          {uyarilar.map((u, i) => (
            <p key={i} className="uyari">
              {u}
            </p>
          ))}
        </div>

        <ul className="liste">
          {fisler.map((f) => (
            <li key={f.id}>
              <a href={f.url} target="_blank" rel="noreferrer" aria-label="Taramayı büyüt">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={`${f.satici || "Fiş"} taraması`} />
              </a>
              <div className="bilgi">
                <div className="ust">
                  <strong>{f.satici || "İşyeri okunamadı"}</strong>
                  <button className="sil" onClick={() => sil(f)} aria-label={`${f.satici || "Fişi"} sil`}>
                    Sil
                  </button>
                </div>
                <span className="tarih">{tarihYaz(f.tarih)}</span>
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
                {f.kontrol && <span className="kontrol">Tutar net okunmadı, kontrol edin.</span>}
              </div>
            </li>
          ))}
        </ul>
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
                  {[...toplamlar].map(([b, k]) => para(k, b)).join(" + ") || "Tutar yok"}
                </strong>
              </div>
              <button className="ana" onClick={indir} disabled={pdfHazirlaniyor || bekleyen > 0}>
                {pdfHazirlaniyor ? "Hazırlanıyor" : "PDF indir"}
              </button>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
