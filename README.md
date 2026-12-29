# Fiş Tarayıcı

**Canlı: https://fis-tarayici.vercel.app**

Fişleri yan yana dizip tek fotoğrafta çekin. Uygulama her fişi ayırır, düzeltir, tutarını ve kategorisini okur, hepsini tek PDF ya da Excel masraf formu olarak indirir.

Her şey tarayıcıda, cihazın kendisinde çalışır. Fotoğraflar hiçbir sunucuya gönderilmez, API anahtarı gerekmez.

## Özellikler

- Tek fotoğrafta birden çok fiş; eğik ve ters duranlar da düzeltilir
- İşyeri, tarih, kategori ve toplam tutar; fiş numarası da okunur; hepsi elle düzeltilebilir
- Kategori toplamları ve genel toplam
- Her fiş ayrı sayfada olacak şekilde tek PDF
- Fişlerden doldurulmuş masraf formu (Excel)
- WhatsApp için kopyalanabilir özet mesaj
- HEIC fotoğrafları otomatik JPEG'e çevirme

## İyi sonuç için

Fişleri koyu ve düz bir zemine, aralarında boşluk bırakarak dizin. Soluk, buruşuk ya da uzaktan çekilmiş fişlerde okuma hatası olabilir; toplamı kullanmadan önce tutarları kontrol edin.

## Çalıştırma

```bash
bun install
bun run dev
```

Uygulama http://localhost:4200 adresinde açılır.

## Kullanılanlar

[Next.js](https://nextjs.org), [Tesseract.js](https://github.com/naptha/tesseract.js), [pdf-lib](https://github.com/Hopding/pdf-lib), [ExcelJS](https://github.com/exceljs/exceljs), [heic-to](https://github.com/hoppergee/heic-to)

---

Yapan: [Ulaş Can Demirbağ](https://github.com/ulascan54). İşinize yaradıysa [repoya yıldız verebilirsiniz](https://github.com/ulascan54/fis-tarayici) ⭐
