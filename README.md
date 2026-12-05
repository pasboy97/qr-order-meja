# QR Order Meja

QR Order Meja adalah aplikasi pemesanan makanan lewat QR meja dengan pembayaran QRIS dan layar serta printer dapur.

## Fitur Utama

- Order makanan lewat scan QR meja. Setiap meja punya token dan QR unik yang membuka menu dengan nama meja sudah terisi.
- Menu pelanggan mobile-first dengan banner nama toko, kartu info restoran, nomor meja, tab kategori, pencarian, daftar menu ringkas, placeholder foto rapi, dan aksen biru primary.
- Modifier menu: grup wajib atau opsional dengan batas pilihan, harga tambahan, dan snapshot pilihan pada setiap item pesanan.
- Checkout pelanggan dengan catatan per item, upsell Menu Terkait, info pelanggan opsional, serta rincian pajak PB1 dan service charge.
- Layar dapur yang menerima pesanan baru, menampilkan kolom Baru, Diproses, dan Siap, serta mencetak tiket pesanan ke printer dapur lengkap dengan modifier.
- Kasir berbasis mode: **Open Bill**, **Take Away**, dan **Bayar di Tempat**. Alurnya pilih mode, pilih menu, lalu pilih meja/pembayaran pada langkah terakhir.
- Open Bill: pesan dulu dan bayar di akhir. Bill aktif ditampilkan ringkas dan bisa ditambah pesanan atau ditutup dengan tunai/QRIS.
- Take Away dan Bayar di Tempat: bayar tunai atau QRIS di awal, lalu pesanan langsung diteruskan ke dapur.
- Pembayaran mandiri dengan QRIS melalui SumoPod Managed Payment, lengkap dengan masa berlaku, status pembayaran, dan pembaruan status pesanan.
- Login staf, kelola menu, kelola modifier, unggah foto menu, kelola meja, cetak QR meja, dan pengaturan toko.
- Manajemen pengguna admin: tambah akun staf, edit nama/email/peran/status, reset kata sandi, dan hapus akun dengan pengaman akun sendiri serta admin terakhir.
- Shift kasir: mulai shift dengan modal awal, atribusi pembayaran tunai ke kasir yang bertugas, serah terima uang fisik dengan hitung selisih, dan riwayat shift untuk admin.

## Peran Staf

- `admin`: membuka Dapur, Kasir, Antar, Kelola Menu, Kelola Meja, Kelola Pengguna, Riwayat Shift, dan Pengaturan Toko.
- `kasir`: membuka Kasir untuk membuat pesanan langsung dine-in atau take away, memulai/menutup shift, konfirmasi pembayaran tunai, mencetak struk, dan mengelola open bill per meja termasuk penutupan dengan tunai atau QRIS.
- `pramusaji`: membuka Antar untuk menandai pesanan siap sebagai sudah diantar.

Akun dibuat dari `ADMIN_EMAIL`, `KASIR_EMAIL`, dan `PRAMUSAJI_EMAIL` saat seeder dijalankan. Pengguna yang sudah login tetapi tidak berhak atas suatu halaman diarahkan ke halaman utama perannya.

## Stack

- Rust dengan Laravel for Rust (Axum dan Tokio).
- SQLite sebagai database utama dan penyimpanan sesi.
- Inertia v3, React, TypeScript, dan Tailwind CSS untuk antarmuka.
- Vite Plus untuk build frontend. Node.js hanya dipakai saat build, bukan runtime server.
- Lucide untuk ikon, crate `qrcode` untuk QR meja, dan SumoPod Managed Payment untuk QRIS.
- Server-Sent Events untuk pembaruan layar dapur dan status pesanan pelanggan.

## Tangkapan Layar

Belum ada berkas tangkapan layar halaman menu, pembayaran QRIS, dan layar dapur di repositori ini. Screenshot perlu diambil dari aplikasi yang berjalan sebelum ditambahkan ke README.

## Menjalankan di Lokal

### Prasyarat

- Rust 1.99 atau lebih baru.
- Node.js 22.18+, 24.11+, atau 26+, beserta npm.
- SQLite tidak perlu dijalankan sebagai layanan terpisah. Database dibuat sebagai file di `storage/app/database.sqlite`.

### Langkah

1. Siapkan environment.

   ```shell
   cp .env.example .env
   laravel key:generate
   ```

   Jika perintah `laravel` belum tersedia, gunakan `cargo run -- key:generate`. Sesuaikan `APP_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `KASIR_EMAIL`, `KASIR_PASSWORD`, `PRAMUSAJI_EMAIL`, `PRAMUSAJI_PASSWORD`, dan variabel SumoPod di `.env`.

2. Build frontend.

   ```shell
   npm install
   npm run build
   ```

3. Jalankan migrasi dan seed akun staf.

   ```shell
   laravel migrate
   laravel db:seed
   ```

   Jika memakai binary langsung, jalankan `cargo run -- migrate` lalu `cargo run -- db:seed`. Untuk membangun ulang database lokal dari awal, gunakan `laravel migrate:fresh --seed`.

4. Jalankan server.

   ```shell
   cargo run
   ```

   Server berjalan di `http://localhost:8000`. Untuk build production, jalankan `cargo build --release` lalu jalankan `target/release/qr-order-meja` dari direktori proyek.

### Menguji Pembayaran QRIS Sandbox

Kredensial SumoPod dapat diatur dari `/admin/pengaturan` pada bagian **Payment Gateway SumoPod**: mode Sandbox/Live, base URL API, API key, webhook signing secret, dan webhook token. Nilai secret disimpan di database, ditampilkan termasking, dan tidak pernah dikirim penuh ke frontend.

Sebagai fallback untuk deployment lama, aplikasi tetap membaca `SUMOPOD_API_KEY`, `SUMOPOD_BASE_URL`, dan `SUMOPOD_WEBHOOK_SECRET` dari environment bila kolom terkait di database kosong. `QRIS_EXPIRY_MINUTES` tetap diatur dari environment. Daftarkan URL webhook publik yang ditampilkan di halaman pengaturan ke dashboard SumoPod. Setelah itu, buat pesanan dari halaman menu dan selesaikan pembayaran di sandbox SumoPod.

### Menyiapkan Printer Dapur

Buka `/dapur` di perangkat dapur, lalu jalankan Chrome dengan opsi `--kiosk-printing` agar tiket 80mm tercetak tanpa dialog. Tanpa opsi tersebut, browser tetap menampilkan dialog cetak.

### Foto Menu dan Pengaturan Toko

Foto menu diunggah dari `/admin/menu` dan disimpan di disk `public` pada `storage/app/public/menu`. File disajikan dari `/storage/...`. Pastikan direktori `storage/app/public` dapat ditulis saat runtime dan ikut dipertahankan saat deploy.

Nama toko, jam buka, pajak PB1, service charge, dan mode pajak diatur di `/admin/pengaturan`. Nilai default pajak dan service adalah 0. Mode `ditambah` menambahkan biaya ke total, sedangkan mode `termasuk` menandai biaya sebagai bagian dari harga menu.

Pesanan take away memakai `pesanan.meja_id = NULL`, `tipe = takeaway`, dan `nama_pelanggan` opsional. Pesanan dine-in tetap memakai meja aktif. Tampilan dapur, kasir, antar, dan halaman pembayaran menampilkan "Take Away" bila tidak ada meja.

## Rencana Berikutnya

- Promo dan voucher.
- Loyalty pelanggan.
- Struk digital melalui email setelah pembayaran.

## Alur Singkat

### Pelanggan

1. Pelanggan memindai QR di meja dan membuka `/m/:tokenMeja`.
2. Pelanggan mencari menu, memilih kategori, membuka detail menu, memilih modifier, menulis catatan, lalu menambahkan ke keranjang.
3. Pelanggan membuka Checkout, meninjau item, mengubah jumlah atau modifier, memilih Menu Terkait, dan mengisi nomor HP atau email bila ingin struk.
4. Halaman `/pesanan/:kode` menampilkan ringkasan biaya yang bisa dibuka, QRIS, nominal, dan hitung mundur pembayaran.
5. Setelah pembayaran diterima, pesanan masuk ke dapur dan statusnya dapat diikuti sampai siap.

### Staf

1. Staf masuk di `/masuk`.
2. Layar `/dapur` menampilkan pesanan baru, yang sedang diproses, dan yang siap, termasuk modifier dan catatan item, serta mencetak tiket sekali per pesanan.
3. Staf mengubah status pesanan dari Baru ke Diproses, lalu ke Siap.
4. Kasir memilih mode **Open Bill**, **Take Away**, atau **Bayar di Tempat**. Selanjutnya kasir memilih menu dan modifier, lalu memilih meja atau nama pelanggan pada langkah terakhir.
5. **Open Bill** menampilkan daftar bill aktif. Item baru otomatis masuk ke bill meja yang sama bila bill masih aktif, atau membuat bill baru. Bill ditutup dengan tunai atau QRIS.
6. **Take Away** dan **Bayar di Tempat** dibayar di awal. Tunai langsung diteruskan ke dapur; QRIS menunggu pembayaran lalu masuk dapur setelah webhook lunas.
7. Staf mengelola menu, foto, dan modifier di `/admin/menu`, meja beserta QR-nya di `/admin/meja`, akun staf di `/admin/pengguna`, riwayat shift di `/admin/shift`, serta nama toko dan komponen biaya di `/admin/pengaturan`.

### Mode Kasir

Halaman Kasir memakai layout ringkas tiga zona: katalog menu di kiri, ringkasan pesanan dan pembayaran di kanan, serta pesanan hari ini di bawah. Alur utamanya selalu: pilih mode, pilih menu dan modifier, periksa ringkasan, lalu pilih meja atau pembayaran pada langkah terakhir.

- **Open Bill**: pesanan masuk dapur sebelum dibayar. Daftar bill aktif menampilkan meja, total berjalan, dan jumlah pesanan. Item baru otomatis ditambahkan ke bill meja yang masih aktif, atau membuat bill baru bila belum ada. Bill ditutup dengan tunai atau QRIS.
- **Take Away**: tanpa meja, nama pelanggan opsional, lalu bayar tunai atau QRIS di awal.
- **Bayar di Tempat**: pilih meja pada langkah terakhir, lalu bayar tunai atau QRIS di awal. Pesanan ini tidak digabung ke open bill meski meja sedang punya bill aktif.

Katalog menu memiliki pencarian, filter kategori, tombol **Opsi** untuk membuka modal modifier/catatan, dan tombol **+** untuk tambah cepat. Menu dengan modifier wajib selalu membuka modal terlebih dahulu.

Ringkasan harian dan daftar pesanan hari ini tetap tersedia di bawah alur transaksi agar tidak mengganggu proses input.

### Shift Kasir dan Serah Terima

Kasir wajib memulai shift sebelum menerima pembayaran tunai. Banner shift selalu tampil di halaman Kasir:

- **Mulai Shift**: isi uang awal/modal. Nilai awal disarankan dari uang yang diserahkan pada shift sebelumnya.
- **Selama shift**: tampil jam mulai, uang awal, total tunai berjalan, dan uang yang seharusnya ada di drawer.
- **Serah Terima / Tutup Shift**: masukkan uang fisik yang diserahkan, pilih penerima (kasir/admin), dan isi catatan bila perlu. Selisih dihitung otomatis dari `uang diserahkan - (uang awal + total tunai sistem)` dan ditandai merah bila minus.
- Pembayaran tunai—pesanan langsung tunai, tutup bill tunai, dan tandai lunas tunai—dicatat ke `pembayaran.kasir_id` sehingga masuk ke total shift kasir tersebut.
- Tanpa shift aktif, transaksi tunai ditolak dengan pesan **"Mulai shift dulu untuk menerima tunai."** QRIS tetap berjalan normal.
- Admin melihat seluruh riwayat shift di `/admin/shift`, termasuk kasir, mulai–selesai, uang awal, total tunai, uang diserahkan, selisih, penerima, dan catatan.

## Variabel Lingkungan

Salin `.env.example` menjadi `.env`. Variabel utama yang perlu disesuaikan:

```env
APP_NAME="QR Order Meja"
APP_ENV=local
APP_KEY=<kunci-aplikasi>
APP_DEBUG=true
APP_URL=http://localhost:8000

ADMIN_EMAIL=<email-staf>
ADMIN_PASSWORD=<kata-sandi-staf>
KASIR_EMAIL=<email-kasir>
KASIR_PASSWORD=<kata-sandi-kasir>
PRAMUSAJI_EMAIL=<email-pramusaji>
PRAMUSAJI_PASSWORD=<kata-sandi-pramusaji>

SUMOPOD_API_KEY=<kunci-api-sumopod>
SUMOPOD_BASE_URL=https://api-pay-sandbox.sumopod.com
SUMOPOD_WEBHOOK_SECRET=<secret-webhook-sumopod>
QRIS_EXPIRY_MINUTES=15

DB_CONNECTION=sqlite
DATABASE_URL=sqlite://storage/app/database.sqlite?mode=rwc&journal_mode=wal&synchronous=normal

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=false
SESSION_CONNECTION=
SESSION_TABLE=sesi
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
```

Variabel lain dari `.env.example`:

| Kelompok | Variabel |
| --- | --- |
| Log | `LOG_CHANNEL`, `LOG_LEVEL`, `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_HEADERS` |
| Redis | `REDIS_URL`, `REDIS_DB`, `REDIS_CACHE_DB` |
| Cache | `CACHE_STORE`, `DB_CACHE_CONNECTION`, `DB_CACHE_TABLE`, `DB_CACHE_LOCK_CONNECTION`, `DB_CACHE_LOCK_TABLE` |
| Queue | `QUEUE_CONNECTION`, `DB_QUEUE_CONNECTION`, `DB_QUEUE_TABLE`, `DB_QUEUE`, `DB_QUEUE_FAILED_CONNECTION`, `DB_QUEUE_FAILED_TABLE`, `REDIS_QUEUE_CONNECTION`, `REDIS_QUEUE` |
| Keamanan | `BCRYPT_ROUNDS` |
| Broadcasting | `BROADCAST_CONNECTION`, `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, `REVERB_HOST`, `REVERB_PORT`, `REVERB_SCHEME`, `VITE_REVERB_APP_KEY`, `VITE_REVERB_HOST`, `VITE_REVERB_PORT`, `VITE_REVERB_SCHEME` |
| Penyimpanan | `FILESYSTEM_DISK` |
| Email | `MAIL_MAILER`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `RESEND_API_KEY` |
| SMS | `SMS_SENDER`, `SMS_FROM`, `TELNYX_KEY`, `TELNYX_MESSAGING_PROFILE_ID` |
| Slack | `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET` |
| AWS dan SQS | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`, `AWS_USE_PATH_STYLE_ENDPOINT`, `SQS_PREFIX`, `SQS_QUEUE`, `SQS_SUFFIX` |
| Inertia | `INERTIA_SSR` |

Jangan menyimpan kunci SumoPod, kata sandi, atau secret lain di repositori. Isi hanya di `.env` server atau environment proses.

## Catatan Deploy

- Build production dengan `cargo build --release` dan `npm run build`. Binary hasil build ada di `target/release/qr-order-meja`.
- Letakkan binary bersama direktori `public/`, `resources/views/`, dan `storage/` di server. Jalankan binary dari direktori aplikasi, atau set `APP_BASE_PATH` ke direktori tersebut.
- Gunakan server yang selalu hidup dan punya disk persisten. SQLite dan data aplikasi berada di `storage/app/database.sqlite`; foto menu berada di `storage/app/public/menu`. Hosting yang menghapus disk saat deploy atau mematikan proses saat idle tidak cocok.
- Jalankan satu instance server untuk satu file SQLite, atau pastikan hanya satu proses yang menjadi penulis database. Cadangkan file database secara berkala ke penyimpanan terpisah.
- Set `APP_ENV=production`, `APP_DEBUG=false`, `APP_KEY` yang berbeda dari lokal, dan `APP_URL` ke alamat HTTPS publik.
- Atur kredensial SumoPod dari `/admin/pengaturan` atau isi `SUMOPOD_API_KEY`, `SUMOPOD_BASE_URL`, dan `SUMOPOD_WEBHOOK_SECRET` sebagai fallback. Atur `QRIS_EXPIRY_MINUTES` di environment. Daftarkan URL webhook ke `https://domain-anda/api/sumopod/notifikasi` di dashboard SumoPod.
- Jalankan migrasi dari binary sebelum versi baru melayani permintaan: `./qr-order-meja migrate --force`. Migrasi Pesanan Langsung menambahkan `pesanan.tipe`, `pesanan.nama_pelanggan`, dan membuat `pesanan.meja_id` nullable untuk take away. Migrasi pengguna menambahkan `pengguna.nama` dan `pengguna.aktif`; migrasi shift membuat tabel `shift` dan menambahkan `pembayaran.kasir_id`. Pada instalasi pertama, jalankan juga `./qr-order-meja db:seed --force` untuk membuat akun staf dari `ADMIN_EMAIL` dan `ADMIN_PASSWORD`.
- Jalankan server di balik reverse proxy HTTPS dan process manager, lalu arahkan health check ke `/up`.
- Pasang Chrome dengan `--kiosk-printing` di perangkat dapur agar tiket 80mm tercetak otomatis saat membuka `/dapur`.
