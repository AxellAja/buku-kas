# Buku Kas

Aplikasi pencatat keuangan pribadi bergaya retro. Jalan **tanpa internet**, tanpa akun, tanpa server. Semua catatan tersimpan di perangkatmu sendiri.

**Buka:** https://axellaja.github.io/buku-kas/

Ada dua tema retro: **Klasik** (abu-abu perak, teal, dan bilah judul biru ala Windows 98) dan **Arcade** (ungu gelap dengan warna neon). Saldo tampil di layar LCD tujuh segmen. Tema bisa mengikuti pengaturan terang atau gelap di perangkat.

## Fitur

- **Dompet**: tunai, rekening bank, e-wallet. Saldo total dan kekayaan bersih terlihat di Beranda.
- **Catat cepat**: ketik seperti ngobrol, kategori dan tanggal dikenali otomatis.
  - `makan siang 25rb`
  - `gaji +7,5jt`
  - `bensin 30.000 kemarin`
  - `kopi 18rb gopay`
- **Jenis transaksi**: pengeluaran, pemasukan, pindah antar dompet, menabung ke target, dan utang atau piutang.
- **Anggaran bulanan** per kategori, dengan peringatan saat terpakai 80 persen.
- **Target tabungan** dengan saran setoran per bulan. Ada aturan nabung otomatis: persen dari pemasukan dan pembulatan belanja.
- **Tagihan dan pemasukan berulang** (bulanan, mingguan, tahunan). Bisa dicatat otomatis saat jatuh tempo atau hanya diingatkan.
- **Utang dan piutang** dengan jatuh tempo. Bisa dibayar bertahap sampai lunas.
- **Split bill**: diskon, pajak, dan service dihitung, bagian teman otomatis menjadi piutang.
- **Aset dan kekayaan bersih**.
- **Laporan** bulanan dan tahunan: grafik enam bulan terakhir, pengeluaran per hari, per kategori, catatan otomatis, dan ekspor CSV.
- **Riwayat** dengan pencarian dan filter jenis, dompet, dan kategori.
- **Pengingat** di Beranda: tagihan dan utang yang segera jatuh tempo, anggaran hampir habis, dan cadangan data yang sudah lama.
- **Cadangan dan pulihkan** lewat berkas JSON, tombol sembunyikan angka, dan data contoh untuk mencoba.

## Pasang dan pakai offline

1. Buka alamat di atas **sekali saat ada internet**. Tunggu chip di pojok atas berubah menjadi **SIAP OFFLINE**. Artinya semua berkas aplikasi sudah tersimpan di perangkat.
2. Setelah itu matikan data dan Wi-Fi, lalu buka lagi. Aplikasi tetap jalan dan chip menampilkan **OFFLINE**.

Supaya muncul sebagai aplikasi di layar utama:

- **Android (Chrome)**: menu ⋮, lalu *Pasang aplikasi*.
- **iPhone (Safari)**: tombol Bagikan, lalu *Tambah ke Layar Utama*.
- **Komputer (Chrome atau Edge)**: ikon pasang di kolom alamat.

Di Android, tekan lama ikon aplikasi untuk pintasan **Catat transaksi**.

## Data kamu

- Catatan disimpan di penyimpanan browser (`localStorage`) pada perangkat yang kamu pakai. Tidak ada yang dikirim ke server.
- Data **tidak tersinkron** antar perangkat. Untuk memindahkan, simpan cadangan di satu perangkat lalu pulihkan di perangkat lain (Pengaturan, bagian data dan cadangan).
- Menghapus data situs atau cache browser ikut menghapus catatan. **Simpan cadangan secara berkala.** Begitu ada 20 transaksi atau lebih, Beranda mengingatkan kalau sudah lebih dari 14 hari tanpa cadangan.
- Di iPhone, Safari dapat membersihkan data situs yang tidak dibuka sekitar tujuh hari, kecuali aplikasi sudah dipasang ke Layar Utama. Pasang aplikasinya dan simpan cadangan.
- Di Pengaturan ada tombol untuk meminta penyimpanan permanen. Tidak semua browser mengabulkan.
- Repo ini publik karena GitHub Pages gratis mensyaratkannya. Yang ada di repo hanya kode aplikasi, bukan datamu.

## Menjalankan di komputer sendiri

Tidak ada langkah build. Cukup sajikan foldernya dengan server statis apa pun, misalnya:

```sh
python3 -m http.server 8080
# buka http://localhost:8080/
```

Service worker berjalan di `localhost`, jadi mode offline bisa dicoba di sana.

## Tes

```sh
npm test               # tes logika dan daftar berkas offline (Node.js, tanpa dependensi, diuji di Node 22)
npm run test:browser   # tes di browser sungguhan, butuh Playwright terpasang
```

Tes browser membuka aplikasi, menunggu service worker siap, memutus jaringan, lalu mencatat transaksi, membuat target, dan memeriksa laporan tanpa internet.

## Merilis versi baru

Setiap rilis, ubah nomor versi di **tiga tempat** supaya sama (`npm test` memeriksanya):

1. `VERSION` di `sw.js` (bentuknya `bukukas-1.0.0`)
2. `APP_VERSION` di `js/env.js`
3. `version` di `package.json`

Berkas baru yang dibutuhkan aplikasi harus ditambahkan ke daftar `SHELL` di `sw.js`. Tanpa itu berkasnya tidak tersimpan offline, dan tes akan memberi tahu.

Setelah di-push ke `main`, GitHub Pages memperbarui situs. Pengguna yang sudah memasang melihat banner **Versi baru tersedia** dan bisa memuat ulang kapan saja. Pembaruan tidak dipaksakan, jadi tidak memotong catatan yang sedang diketik.

## Struktur

```
index.html            kerangka halaman
sw.js                 service worker (simpan semua berkas untuk offline)
manifest.webmanifest  data pemasangan aplikasi
css/                  retro.css (tema dan komponen), app.css (tata letak layar)
js/                   store, calc, parse (catat cepat), tampilan per layar
fonts/                huruf bitmap dan teks, beserta lisensinya
icons/                ikon aplikasi
tests/                tes logika, daftar offline, dan browser
tools/                pembuat ikon
```

## Lisensi huruf

Aplikasi memuat sebagian huruf (subset) dari GNU Unifont (SIL OFL 1.1 atau GPLv2+ dengan pengecualian penyematan font) dan DejaVu Sans Condensed (lisensi Bitstream Vera dan Arev). Teks lengkapnya ada di [`fonts/LICENSE.txt`](fonts/LICENSE.txt).
