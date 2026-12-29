# Fiş Tarayıcı

**Canlı: https://fis-tarayici.vercel.app**

Fişleri yan yana dizip tek fotoğrafta çekin. Uygulama her fişi ayırır, düzeltir, tutarını ve kategorisini okur, hepsini tek PDF olarak indirir.

Her şey tarayıcıda, cihazın kendisinde çalışır. Fotoğraflar hiçbir sunucuya gönderilmez, API anahtarı gerekmez.

## Özellikler

- Tek fotoğrafta birden çok fiş; eğik ve ters duranlar da düzeltilir
- İşyeri, tarih, kategori ve toplam tutar; hatalı okunan tutar ve kategori elle düzeltilebilir
- Kategori toplamları ve genel toplam
- Her fiş ayrı sayfada olacak şekilde tek PDF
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

[Next.js](https://nextjs.org), [Tesseract.js](https://github.com/naptha/tesseract.js), [pdf-lib](https://github.com/Hopding/pdf-lib), [heic-to](https://github.com/hoppergee/heic-to)

---

Yapan: [Ulaş Can Demirbağ](https://github.com/ulascan54). İşinize yaradıysa [repoya yıldız verebilirsiniz](https://github.com/ulascan54/fis-tarayici) ⭐
