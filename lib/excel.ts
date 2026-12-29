import type { Borders, BorderStyle, Cell } from "exceljs";

export type Masraf = {
  tarih: string | null;
  belgeNo: string;
  aciklama: string;
  kurus: number | null;
  para: string;
};

const FORM_SATIRI = 24;
const PARA = "#,##0.00";

// Masraf formu: her fiş bir satır, altta toplamlar ve imza alanları.
// Farklı para birimleri toplanamaz; her biri kendi sayfasına yazılır.
export async function excelYap(masraflar: Masraf[]) {
  const { default: ExcelJS } = await import("exceljs");
  const kitap = new ExcelJS.Workbook();
  const paralar = [...new Set(masraflar.map((m) => m.para))];

  for (const p of paralar) {
    const satirlar = masraflar.filter((m) => m.para === p);
    const adet = Math.max(FORM_SATIRI, satirlar.length);
    const ilk = 4;
    const son = ilk + adet - 1;
    const toplam = son + 1;
    const imza = toplam + 6;
    const s = kitap.addWorksheet(paralar.length > 1 ? `Masraf Listesi ${p}` : "Masraf Listesi", {
      pageSetup: {
        paperSize: 9,
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        // İmza alanı bölünmesin: 40 fişe kadar tek sayfaya sığar, sonrasında başlık her sayfada tekrarlanır.
        fitToHeight: adet > 40 ? 0 : 1,
        printTitlesRow: "1:3",
        horizontalCentered: true,
        printArea: `A1:F${imza + 1}`,
        margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
      },
    });
    s.columns = [5, 16, 12, 65, 22, 22].map((width) => ({ width }));

    const yaz = (
      adres: string,
      deger: Cell["value"],
      { boy = 12, kalin = false, yatay = "left" as "left" | "center" | "right", bicim = "", dikey = "middle" as "middle" | "bottom" } = {},
    ) => {
      const h = s.getCell(adres);
      h.value = deger;
      h.font = { name: "Times New Roman", size: boy, bold: kalin };
      h.alignment = { horizontal: yatay, vertical: dikey, shrinkToFit: true };
      if (bicim) h.numFmt = bicim;
    };
    const cerceve = (r1: number, r2: number, ic: BorderStyle, dis: BorderStyle = "medium") => {
      for (let r = r1; r <= r2; r++)
        for (let c = 1; c <= 6; c++) {
          const b: Partial<Borders> = {
            top: { style: r === r1 ? dis : ic },
            bottom: { style: r === r2 ? dis : ic },
            left: { style: c === 1 ? dis : ic },
            right: { style: c === 6 ? dis : ic },
          };
          s.getCell(r, c).border = b;
        }
    };
    for (let r = 1; r <= imza; r++) s.getRow(r).height = 30;
    s.getRow(imza + 1).height = 89;

    cerceve(1, 1, "medium");
    cerceve(2, 2, "thin");
    cerceve(3, 3, "medium");
    cerceve(ilk, son, "thin");
    cerceve(toplam, toplam + 1, "medium");
    cerceve(toplam + 2, toplam + 2, "medium");
    cerceve(toplam + 3, toplam + 5, "thin");
    cerceve(imza, imza + 1, "medium");

    s.mergeCells("A1:F1");
    yaz("A1", "M A S R A F   L İ S T E S İ", { boy: 24, kalin: true, yatay: "center" });
    s.mergeCells("E2:F2");
    yaz("E2", `TARİH : ${new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" })}`, {
      boy: 16,
      kalin: true,
    });
    ["NO", "TARİH", "BELGE NO", "AÇIKLAMA", "BELGELİ", "BELGESİZ"].forEach((b, i) =>
      yaz(`${"ABCDEF"[i]}3`, b, { boy: 11, kalin: true, yatay: "center" }),
    );

    for (let i = 0; i < adet; i++) {
      const r = ilk + i;
      const m = satirlar[i];
      yaz(`A${r}`, i + 1, { boy: 11, yatay: "center" });
      yaz(`B${r}`, m?.tarih ? new Date(`${m.tarih}T00:00:00Z`) : null, { bicim: "dd/mm/yyyy", yatay: "center" });
      yaz(`C${r}`, m?.belgeNo || null, { yatay: "center" });
      yaz(`D${r}`, m?.aciklama || null);
      yaz(`E${r}`, m && m.kurus !== null ? m.kurus / 100 : null, { bicim: PARA, yatay: "right" });
      yaz(`F${r}`, null, { bicim: PARA, yatay: "right" });
    }

    const tutar = satirlar.reduce((a, m) => a + (m.kurus ?? 0), 0) / 100;
    const ek = p === "TRY" ? "" : ` (${p})`;
    const kalinSag = { kalin: true, yatay: "right" as const };
    yaz(`D${toplam}`, `TOPLAM${ek}`, kalinSag);
    yaz(`E${toplam}`, { formula: `SUM(E${ilk}:E${son})`, result: tutar }, { ...kalinSag, bicim: PARA });
    yaz(`F${toplam}`, { formula: `SUM(F${ilk}:F${son})`, result: 0 }, { ...kalinSag, bicim: PARA });
    s.mergeCells(`E${toplam + 1}:F${toplam + 1}`);
    yaz(`D${toplam + 1}`, `GENEL TOPLAM${ek}`, kalinSag);
    yaz(
      `E${toplam + 1}`,
      { formula: `E${toplam}+F${toplam}`, result: tutar },
      { kalin: true, yatay: "center", bicim: PARA },
    );

    s.mergeCells(`A${toplam + 2}:F${toplam + 2}`);
    ["TANZİM EDENİN:", "ADI SOYADI:", "GÖREVİ:"].forEach((b, i) => {
      const r = toplam + 3 + i;
      s.mergeCells(`A${r}:B${r}`);
      s.mergeCells(`C${r}:F${r}`);
      yaz(`A${r}`, b, { boy: 10, kalin: true, yatay: "right", dikey: "bottom" });
      yaz(`C${r}`, null);
    });
    for (const r of [imza, imza + 1]) {
      s.mergeCells(`A${r}:C${r}`);
      s.mergeCells(`E${r}:F${r}`);
    }
    yaz(`A${imza}`, "TALEP EDEN KİŞİ", { kalin: true, yatay: "center" });
    yaz(`D${imza}`, "MUHASEBE DEPARTMANI", { kalin: true, yatay: "center" });
    yaz(`E${imza}`, "ONAY", { kalin: true, yatay: "center" });
  }

  return new Blob([await kitap.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
