# 500 English

Aplikasi web (PWA) gratis untuk belajar **percakapan bahasa Inggris** dengan terjemahan Indonesia. Bisa dipasang di HP dan dipakai offline.

- 5 bab: Percakapan Sehari-hari, Wawancara, Podcast, Profesional & Kerja, Filsafat
- Tiap bab punya 5 level, masing-masing 200 percakapan (Beginner #1–200 sampai Advanced #801–1000)
- Terjemahan Indonesia bisa disembunyikan, ketuk kalimat untuk mengintip
- Suara bahasa Inggris per kalimat (Web Speech API, tanpa server)
- Quotes berbobot dengan terjemahan, kategori, dan pencarian
- Progres, favorit, dan hari beruntun tersimpan di perangkat (localStorage)
- Tema Terang, Sepia, Gelap, ukuran teks, dan mode offline

## Jalankan di komputer

Tidak perlu build. Cukup server statis:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Struktur

```
index.html, assets/        tampilan dan logika (HTML, CSS, JS murni)
data/content/chapters.json judul bab
data/content/ch{1-5}/l{1-5}.json   percakapan per bab per level
data/content/quotes/q*.json        quotes (maks 1000 per file)
data/index/, data/meta.json        dibuat otomatis oleh tools/build.py
sw.js                      service worker (cache offline)
```

## Menambah isi

1. Tambahkan percakapan ke file level yang sesuai, misalnya `data/content/ch1/l2.json` untuk Bab 1 Level 2.
   - `id` diawali nomor bab, contoh `c1_2045`, dan harus unik.
   - `n` adalah nomor urut di dalam rentang levelnya (Level 2 = 201–400).
   - Field: `t` judul, `ti` judul Indonesia, `st`/`sti` suasana, `c` pemeran, `d` dialog (`s`, `en`, `id`), `v` kosakata (`t`, `k`, `m`).
2. Quotes: field `n`, `cat`, `en`, `id`, `a` (tokoh), `src` (sumber). Hanya pakai kutipan asli dengan atribusi yang benar; kalau tidak jelas asalnya, tulis sebagai peribahasa atau tanpa nama.
3. Jalankan `python3 tools/build.py`. Script ini membuat ulang indeks, mengecek id/judul/quote ganda, dan menaikkan versi cache offline.

Font: Fraunces dan Plus Jakarta Sans (SIL Open Font License, lihat `assets/fonts/`).
