import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fiş Tarayıcı",
  description: "Fişleri çek, tutarları gör, tek PDF olarak indir.",
  authors: [{ name: "Ulaş Can Demirbağ", url: "https://github.com/ulascan54" }],
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
