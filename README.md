# Buku Kas

Aplikasi pencatat keuangan pribadi bergaya retro. Jalan **tanpa internet**, tanpa akun, tanpa server. Semua catatan tersimpan di perangkatmu sendiri.

**Buka:** https://axellaja.github.io/buku-kas/

Ada dua tema retro: **Klasik** (abu-abu perak, teal, dan bilah judul biru ala Windows 98) dan **Arcade** (ungu gelap dengan warna neon). Saldo tampil di layar LCD tujuh segmen. Tema bisa mengikuti pengaturan terang atau gelap di perangkat.

## Fitur

- **Dompet**: tunai, rekening bank, e-wallet. Saldo total dan kekayaan bersih terlihat di Beranda.
- **Cocokkan saldo**: ketuk dompet, pilih **Cocokkan saldo**, lalu ketik angka yang tampil di aplikasi bank atau e-wallet (atau jumlah uang tunai yang kamu hitung). Selisihnya dicatat sebagai pemasukan atau pengeluaran berkategori **Penyesuaian** dan bisa diurungkan. Penyesuaian ikut total bulan dan per kategori, tetapi tidak dihitung sebagai belanja hari itu (grafik harian, rata-rata, perkiraan, dan kartu *Pengeluaran terbesar*). Dompet di Beranda menampilkan tanggal terakhir dicocokkan, misalnya *Cocok 23 Des*. Di aplikasi Android, layar ini juga punya tombol seperti **Buka GoPay** atau **Buka BCA** untuk membuka aplikasinya, melihat saldo, lalu kembali. Buku Kas hanya membukanya, tidak membaca apa pun dari aplikasi itu.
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
- **Urungkan hapus**: menghapus perlu dua ketukan, lalu pemberitahuan menawarkan tombol **Urungkan** (juga Ctrl atau Cmd+Z) untuk transaksi, target, tagihan, utang, aset, dan anggaran yang dikosongkan.
- **Pengingat** di Beranda: tagihan dan utang yang segera jatuh tempo, saldo dompet yang menipis, anggaran hampir habis, dan cadangan data yang sudah lama. Batas saldo menipis diatur di Pengaturan, bagian **Pengingat** (kosong berarti mati). Tombol **Lihat** membuka dompetnya, tempat saldonya bisa langsung dicocokkan.
- **Notifikasi ponsel** (aplikasi Android): nyalakan di Pengaturan, bagian **Pengingat**. Pengingat muncul H-1 dan hari-H pukul 09.00 untuk tagihan dan pemasukan berulang yang tidak dicatat otomatis serta utang dan piutang, pada pukul 09.00 terdekat bila ada yang terlambat atau saldo di bawah batas, pukul 20.00 untuk mengingatkan mencatat (pilihan), dan tiap 7 hari untuk cadangan. Nominal tidak ditampilkan bila *Sembunyikan semua angka* aktif.
- **Widget layar utama** (aplikasi Android): saldo semua dompet, pengeluaran bulan ini, dan sampai tiga tagihan, utang, atau saldo menipis terdekat. Pasang dengan menekan lama layar utama ponsel, pilih **Widget**, lalu **Buku Kas**; ketuk widget untuk membuka aplikasi. Saldo bisa disembunyikan lewat Pengaturan, bagian **Tampilan** (*Tampilkan saldo di widget*), dan ikut tersembunyi bila *Sembunyikan semua angka* aktif. Isinya diperbarui setiap kali aplikasi dipakai.
- **Cadangan dan pulihkan** lewat berkas JSON, tombol sembunyikan angka, dan data contoh untuk mencoba.

## Pasang dan pakai offline

1. Buka alamat di atas **sekali saat ada internet**. Tunggu chip di pojok atas berubah menjadi **SIAP OFFLINE**. Artinya semua berkas aplikasi sudah tersimpan di perangkat.
2. Setelah itu matikan data dan Wi-Fi, lalu buka lagi. Aplikasi tetap jalan dan chip menampilkan **OFFLINE**.

Supaya muncul sebagai aplikasi di layar utama:

- **Android (Chrome)**: menu ⋮, lalu *Pasang aplikasi*.
- **iPhone (Safari)**: tombol Bagikan, lalu *Tambah ke Layar Utama*.
- **Komputer (Chrome atau Edge)**: ikon pasang di kolom alamat.

Di Android, tekan lama ikon aplikasi untuk pintasan **Catat transaksi**.

## Aplikasi Android (APK)

Selain versi web, ada file **APK** untuk dipasang seperti aplikasi biasa. Isinya sama dengan versi web, ditambah tombol buka aplikasi bank atau e-wallet, notifikasi, dan widget. Semua berkas ada di dalam aplikasi, jadi tidak perlu GitHub Pages dan tidak butuh internet sama sekali.

1. Di HP, buka https://github.com/AxellAja/buku-kas/releases/latest lalu unduh **Buku-Kas.apk**.
2. Buka berkas yang terunduh. Kalau Android menanyakan, izinkan pemasangan dari sumber itu (browser atau aplikasi Berkas). Kalau Play Protect memperingatkan karena aplikasinya tidak dari Play Store, pilih pasang saja.
3. Buka **Buku Kas** dari daftar aplikasi.

Catatan:

- APK dibangun oleh GitHub Actions ([`android.yml`](.github/workflows/android.yml)) setiap ada tag versi (misalnya `v1.0.1`), atau manual lewat tab **Actions**, pilih *Bangun APK Android*, lalu *Run workflow*. Prosesnya sekitar 5 sampai 10 menit dan memakai Capacitor. Folder [`native/`](native/) berisi pengaturannya.
- **Kunci tanda tangan tidak disimpan di repo.** Android hanya mau memasang APK baru di atas yang lama kalau ditandatangani kunci yang sama.
  - *Tanpa pengaturan tambahan*, setiap pembangunan memakai kunci sementara. APK tetap bisa dipasang, tetapi versi berikutnya ditolak kalau dipasang di atas yang lama. Cara memperbarui: simpan cadangan, hapus aplikasi lama, pasang yang baru, lalu pulihkan cadangan.
  - *Kunci tetap*, disarankan kalau akan sering memperbarui. Buat sekali di komputer yang punya Java:

    ```sh
    keytool -genkeypair -keystore bukukas.p12 -storetype PKCS12 -alias bukukas -keyalg RSA -keysize 2048 -validity 36500
    base64 -w0 bukukas.p12
    ```

    Lalu di GitHub buka **Settings**, **Secrets and variables**, **Actions**, dan buat dua secret: `ANDROID_KEYSTORE_BASE64` (hasil `base64` tadi) dan `ANDROID_KEYSTORE_PASSWORD` (kata sandi yang kamu pilih, dipakai untuk keystore dan kuncinya). Simpan `bukukas.p12` beserta kata sandinya di tempat aman dan jangan di-commit (`.gitignore` dan tes menjaganya). Kalau berkas ini hilang, APK baru tidak bisa dipasang di atas yang lama. Pindah dari kunci sementara ke kunci tetap butuh hapus dan pasang ulang satu kali.
- Notifikasi dibuat ponsel sendiri, tanpa internet. Saat dinyalakan, Android 13 ke atas meminta izin; pengingatnya memakai saluran **Pengingat**. Jadwalnya disusun ulang setiap data berubah atau aplikasi dibuka, jadi buka sesekali. Penghemat baterai bisa menundanya. Kalau tidak muncul, periksa Pengaturan Android, bagian Aplikasi, Buku Kas, Notifikasi.
- Data APK **terpisah** dari data versi web di browser. Untuk pindah, simpan cadangan di salah satunya lalu pulihkan di yang lain.
- Tombol **Simpan cadangan** dan **Ekspor CSV** membuka lembar bagikan Android. Pilih Drive, Berkas, atau kirim ke dirimu sendiri lewat WhatsApp atau email. Untuk memulihkan, pilih berkas cadangan lewat tombol **Pulihkan**.
- Alamat aplikasi di dalam APK (`https://localhost`) jangan diubah (`server.androidScheme` di `native/capacitor.config.json`), karena data tersimpan per alamat.
- iPhone tidak bisa memasang APK. Di iPhone pakai versi web lewat Safari (Tambah ke Layar Utama).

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
npm test               # tes logika, daftar berkas offline, skrip pembungkus Android, dan audit pola UI (Node.js, tanpa dependensi, diuji di Node 22)
npm run test:browser   # tes di browser sungguhan, butuh Playwright terpasang
```

Audit pola UI (`tests/audit.mjs`) menghitung pola yang bermasalah, misalnya menghapus tanpa tombol Urungkan, memakai pola di `ui-ux-audit.json`. Hitungannya tidak boleh melebihi batas di `ui-ux-baseline.json`. Kalau hitungan turun, turunkan angka di baseline supaya tidak bisa naik lagi.

Tes browser membuka aplikasi, menunggu service worker siap, memutus jaringan, lalu mencatat transaksi, membuat target, dan memeriksa laporan tanpa internet. Satu tes lagi menjalankan aplikasi dalam mode Android tiruan (tanpa service worker, cadangan lewat lembar bagikan).

Pembangunan APK sendiri hanya berjalan di GitHub Actions karena butuh Android SDK. Skrip pendukungnya (`native/prepare.mjs` dan `native/patch-android.mjs`) diuji di sini tanpa SDK.

## Merilis versi baru

Setiap rilis, ubah nomor versi di **empat tempat** supaya sama (`npm test` memeriksanya):

1. `VERSION` di `sw.js` (bentuknya `bukukas-1.0.1`)
2. `APP_VERSION` di `js/env.js`
3. `version` di `package.json`
4. `version` di `native/package.json`

Berkas baru yang dibutuhkan aplikasi harus ditambahkan ke daftar `SHELL` di `sw.js`. Tanpa itu berkasnya tidak tersimpan offline, dan tes akan memberi tahu.

Setelah di-push ke `main`, GitHub Pages memperbarui situs. Untuk APK baru, buat tag dengan nomor versi yang sama lalu dorong, misalnya `git tag v1.0.2 && git push origin v1.0.2`. GitHub Actions membangunnya dan menaruhnya di Releases. Pengguna versi web yang sudah memasang melihat banner **Versi baru tersedia** dan bisa memuat ulang kapan saja. Pembaruan tidak dipaksakan, jadi tidak memotong catatan yang sedang diketik.

## Struktur

```
index.html            kerangka halaman
sw.js                 service worker (simpan semua berkas untuk offline)
manifest.webmanifest  data pemasangan aplikasi
css/                  retro.css (tema dan komponen), app.css (tata letak layar)
js/                   store, calc, parse (catat cepat), notify (jadwal notifikasi), widget, tampilan per layar
fonts/                huruf bitmap dan teks, beserta lisensinya
icons/                ikon aplikasi
tests/                tes logika, daftar offline, pembungkus Android, dan browser
tools/                pembuat ikon
native/               pembungkus Android (Capacitor): konfigurasi, ikon, skrip, serta kode Java, tata letak widget, dan gambar di android-src/
.github/workflows/    android.yml: membangun dan menerbitkan APK
```

## Lisensi huruf

Aplikasi memuat sebagian huruf (subset) dari GNU Unifont (SIL OFL 1.1 atau GPLv2+ dengan pengecualian penyematan font) dan DejaVu Sans Condensed (lisensi Bitstream Vera dan Arev). Teks lengkapnya ada di [`fonts/LICENSE.txt`](fonts/LICENSE.txt).
