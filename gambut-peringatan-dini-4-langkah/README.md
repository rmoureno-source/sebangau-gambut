# Peringatan Dini 4 Langkah: Kebakaran Gambut Sabangau

UAS Sistem Informasi Kehutanan, TRPL Politeknik Pertanian Negeri Samarinda.
**Konsep dipilih:** digit NIM 1, Peringatan Dini 4 Langkah (linimasa status risiko H+1 sampai H+4 dengan banner per level).

Aplikasi statis (HTML, CSS, JavaScript murni), semua perhitungan di peramban. Tanpa backend dan tanpa pustaka eksternal.

## Cara menjalankan
Data dimuat lewat `fetch`, jadi buka lewat server lokal, bukan klik ganda:
```
npx serve .
```
Deploy: impor repositori ke Vercel (Framework: Other, tanpa build command).

## Ringkasan
- **Imputasi terbaik (muka air tanah, seed 42, 30 pengulangan):** interpolasi linier, RMSE 0,0248 m, MAPE 1,71%. (Rata-rata bergerak 0,0308 / 2,40%; spline kubik 0,0281 / 2,09%.)
- **Proyeksi:** regresi linier 14 hari terakhir, h = 4.
- **Klasifikasi:** berdasarkan muka air tanah (WT): > −0,4 m Rendah; −0,4 s.d. −0,7 Sedang; −0,7 s.d. −1,0 Tinggi; < −1,0 Ekstrem. Kelembapan tanah < 45% menaikkan satu level.
- **Keterbatasan:** satu lokasi, tren dianggap linier, batas level belum divalidasi, bukan alat peringatan resmi.

## Tangkapan layar
![halaman peringatan](screenshoot/peringatan.png)
![halaman data](screenshoot/data_imputasi.png)
![halaman evaluasi](screenshoot/evaluasi.png)
![halaman metodologi](screenshoot/metodologi.png)

## Sumber
- Dataset Sabangau dari dosen (`sabangau_sample.csv`)
- Mahdiyasa et al. (2025), Ecological Informatics, doi:10.1016/j.ecoinf.2025.103532
- Taufik et al. (2022), Agricultural and Forest Meteorology
- Paket R peatfr (rujukan alur keilmuan saja, kode tidak disalin)
- PP No. 57 Tahun 2016
- Syam'ani (2025), Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1
