import { z } from "zod";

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

const Nokta = z.object({ x: z.number(), y: z.number() });
export type Nokta = z.infer<typeof Nokta>;

export const FisSemasi = z.object({
  satici: z.string().describe("İşyerinin kısa adı; okunmuyorsa boş metin"),
  tarih: z.string().nullable().describe("YYYY-AA-GG; okunmuyorsa null"),
  kategori: z.enum(KATEGORILER),
  tutar: z.number().nullable().describe("Ödenen genel toplam, ör. 1234.5; okunmuyorsa null"),
  para_birimi: z.string().describe("ISO kodu: TRY, EUR, USD..."),
  okunakli: z.boolean().describe("Toplam tutar hiç şüphe bırakmadan okunuyorsa true"),
  koseler: z.object({
    sol_ust: Nokta,
    sag_ust: Nokta,
    sag_alt: Nokta,
    sol_alt: Nokta,
  }),
});
export const YanitSemasi = z.object({ fisler: z.array(FisSemasi) });
export type OkunanFis = z.infer<typeof FisSemasi>;
export type Yanit = z.infer<typeof YanitSemasi>;
