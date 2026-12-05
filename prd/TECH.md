# QR Order Meja: Fondasi Teknis dan Kebutuhan Non-Fungsional

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 8. Kebutuhan Non-Fungsional (SEO, Keamanan, & Performa)
- **SEO**: halaman pelanggan dibuat unik per meja dan per pesanan sehingga tidak untuk dicari. Semua halaman memakai `noindex`.
  - Title `/m/:tokenMeja`: "Menu dan Pesan - Meja 7 | QR Order Meja".
  - Title `/pesanan/:kode`: "Pembayaran Pesanan QRM-250115-K7M2 | QR Order Meja".
  - Halaman staf: "Layar Dapur | QR Order Meja", "Kelola Menu | QR Order Meja", "Kelola Meja | QR Order Meja".
  - Meta description singkat per halaman; Open Graph tidak dipakai karena halaman tidak dibagikan.
- **Keamanan**:
  - Validasi semua input di server (harga, jumlah, status meja dan menu, urutan status).
  - Sanitasi teks menu dan nama meja; keluaran HTML di-escape.
  - Password staf disimpan dengan bcrypt; sesi memakai cookie `httpOnly`, `sameSite=lax`, dan `secure` di production.
  - Rate limit: pembuatan pesanan 10 per menit per IP, login 5 gagal per 15 menit.
- **Larangan Keamanan Palsu**:
  - Jangan memercayai harga, total, atau status dari browser; semuanya dihitung dan diperiksa di server.
  - Jangan menerima webhook SumoPod tanpa verifikasi tanda tangan/secret sesuai dokumentasi SumoPod, pencocokan nominal, dan pemrosesan idempoten.
  - Jangan menaruh `SUMOPOD_API_KEY` di kode frontend atau repo; hanya di `.env` yang masuk `.gitignore`.
  - Jangan membuka `/dapur`, `/admin/*`, dan API staf tanpa pemeriksaan sesi di server.
  - Jangan menyimpan password dalam teks biasa atau hash cepat (MD5, SHA-1, SHA-256).
  - Jangan menulis klaim "anti-curang" atau "100% aman"; sebut perlindungan yang ada: verifikasi tanda tangan, batas laju, dan sesi tertutup.
- **Aksesibilitas**: kontras teks minimal WCAG AA (putih di atas #2563EB sudah memenuhi), label pada setiap input, navigasi keyboard dengan fokus terlihat, alt text pada foto menu, status pesanan juga ditulis sebagai teks (bukan hanya warna).
- **Performa**: foto menu dimuat malas (`loading="lazy"`), halaman menu ringan tanpa framework frontend besar, daftar menu publik di-cache singkat di server (30 detik), dan layar dapur memakai satu koneksi Server-Sent Events.
- **Risiko & Perlindungan Data**:
  - Data pelanggan tidak disimpan (tanpa nama atau nomor HP); hanya meja, item, dan nominal.
  - Siapa pun yang memegang kode pesanan bisa melihat statusnya; kode memuat 4 karakter acak dan halaman tidak memuat data pribadi.
  - Pelanggan bisa memesan dari luar restoran bila mendapat foto QR meja; risiko diterima karena pesanan baru masuk dapur setelah dibayar.
  - Cadangan: file database SQLite disalin berkala (harian) ke penyimpanan terpisah.

## 10. Fondasi Teknis (Untuk Tim Pengembang / Programmer & AI)
- **Bahasa & Framework**: Rust dengan Laravel for Rust (framework resmi Laravel untuk Rust, berbasis Axum dan Tokio), scaffold `laravel new --rust`. Keputusan pemilik proyek 2026-12-05 (sebelumnya dokumen ini memakai tafsiran Node.js bergaya Laravel; tafsiran itu diganti).
- **Tampilan Antarmuka (UI)**: Inertia + React + TypeScript + Tailwind CSS (bawaan scaffold Laravel for Rust) dengan token warna Bab 4, ikon Lucide (`lucide-react`). Halaman pelanggan tetap ringan; keranjang dan interaksi di React.
- **Autentikasi**: login email dan password untuk staf, sesi cookie tersimpan di tabel `sesi`, password di-hash dengan bcrypt. Tidak ada login pelanggan.
- **Database**: SQLite (file lokal) lewat lapisan database Laravel for Rust (fitur `database-sqlite`), migrasi mengikuti pola framework.
- **Larangan Kode**:
  - Jangan membuat lapisan abstraksi atau file pembantu untuk satu pemakaian.
  - Jangan menambah library di luar yang tertulis di dokumen ini.
  - Jangan meninggalkan TODO, kode mati, data dummy di jalur produksi, atau `console.log` debug.
  - Jangan menelan error (try/catch kosong); tampilkan pesan jelas ke pengguna dan catat di log server.
  - Jangan memakai tipe `any` atau mematikan aturan lint dan typecheck.
  - Jangan menyalin logika yang sama (mis. perhitungan total, pemetaan status SumoPod) ke banyak tempat; satu fungsi bersama.
  - Jangan menulis komentar yang hanya mengulang isi kode.
- **Keputusan Teknis**:
  - Laravel for Rust adalah framework resmi (beta) dari Laravel untuk Rust; proyek discaffold dengan `laravel new --rust` dan memakai SQLite (bukan PostgreSQL bawaan) agar satu file database dan mudah di-deploy sebagai satu binary.
  - Frontend memakai Inertia + React + TypeScript + Tailwind bawaan scaffold; build frontend memakai Vite (Node.js hanya untuk build, bukan runtime server).
  - Pembaruan langsung memakai Server-Sent Events (`/api/dapur/stream` dan `/api/pesanan/:kode/stream`) di Axum, jalan di satu proses tanpa layanan tambahan.
  - Cetak tiket memakai fungsi cetak browser dengan CSS `@media print` untuk kertas 80mm; perangkat dapur menjalankan Chrome dengan opsi `--kiosk-printing` agar mencetak tanpa dialog. Tanpa opsi itu dialog cetak tetap muncul.
  - Kedaluwarsa pesanan ditentukan dari `kedaluwarsaPada` saat data dibaca dan dari webhook SumoPod, sehingga tidak butuh cron atau worker terpisah.
  - Kolom "Siap" di layar dapur hanya menampilkan pesanan siap dalam 1 jam terakhir.
  - SumoPod Managed Payment: `POST /api/v1/payments` (header `X-Api-Key`) dengan `order_id` = kode pesanan, `amount` = total, `currency: "IDR"`, `payment_method_type_code: "QRIS"`, serta `success_return_url`/`cancel_return_url` ke `APP_URL/pesanan/:kode`. Respons berisi `payment_link_url` dan `payment_code`; yang ditampilkan ke pelanggan disimpan di `pembayaran.qrUrl` (tautan pembayaran) dan/atau kode QR dari `payment_code`. Base URL sandbox `https://api-pay-sandbox.sumopod.com`; Live memakai base URL produksi dari dashboard setelah Register for Live Access. Biaya QRIS 0,7% + Rp300 dipotong dari dana diterima (pengaturan fee di dashboard SumoPod).
  - Webhook SumoPod diarahkan ke `POST /api/sumopod/notifikasi`; verifikasi tanda tangan/secret dan nama status mengikuti dokumentasi SumoPod Managed Payment Integration (konfirmasi saat Tahap 3 dari dashboard/dokumentasi resmi).
  - QR meja dibuat dengan crate Rust `qrcode` (satu-satunya library tambahan untuk fitur ini).
  - Hosting harus berupa server yang selalu hidup dengan disk persisten (SQLite dan SSE) untuk binary Laravel for Rust; layanan gratis yang tidur atau tanpa disk tidak cocok.

### Struktur Skema Database Nyata
Tabel SQLite (dibuat lewat migrasi Laravel for Rust; nama kolom snake_case, waktu disimpan sebagai timestamp):
```sql
CREATE TABLE pengguna (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  dibuat_pada INTEGER NOT NULL
);

CREATE TABLE sesi (
  id TEXT PRIMARY KEY,
  pengguna_id INTEGER NOT NULL REFERENCES pengguna(id),
  kedaluwarsa_pada INTEGER NOT NULL
);

CREATE TABLE meja (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  aktif INTEGER NOT NULL DEFAULT 1,
  dibuat_pada INTEGER NOT NULL
);

CREATE TABLE menu (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  deskripsi TEXT,
  kategori TEXT NOT NULL,
  harga INTEGER NOT NULL,
  gambar_url TEXT,
  tersedia INTEGER NOT NULL DEFAULT 1,
  disembunyikan INTEGER NOT NULL DEFAULT 0,
  dibuat_pada INTEGER NOT NULL
);

CREATE TABLE pesanan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT NOT NULL UNIQUE,
  meja_id INTEGER NOT NULL REFERENCES meja(id),
  status TEXT NOT NULL DEFAULT 'menunggu_pembayaran'
    CHECK (status IN ('menunggu_pembayaran','dibayar','diproses','siap','kedaluwarsa')),
  total INTEGER NOT NULL,
  dibuat_pada INTEGER NOT NULL,
  dibayar_pada INTEGER,
  dicetak_pada INTEGER
);

CREATE TABLE item_pesanan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pesanan_id INTEGER NOT NULL REFERENCES pesanan(id),
  menu_id INTEGER NOT NULL REFERENCES menu(id),
  nama_menu TEXT NOT NULL,
  harga INTEGER NOT NULL,
  jumlah INTEGER NOT NULL
);

CREATE TABLE pembayaran (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pesanan_id INTEGER NOT NULL UNIQUE REFERENCES pesanan(id),
  sumopod_order_id TEXT NOT NULL UNIQUE,
  transaksi_id TEXT,
  qr_url TEXT NOT NULL,
  nominal INTEGER NOT NULL,
  status_sumopod TEXT NOT NULL DEFAULT 'pending',
  kedaluwarsa_pada INTEGER NOT NULL
);
```

### Variabel Lingkungan (`.env.example`)
```env
PORT=
APP_URL=
DATABASE_PATH=
ADMIN_EMAIL=
ADMIN_PASSWORD=
SUMOPOD_API_KEY=
SUMOPOD_BASE_URL=
SUMOPOD_WEBHOOK_SECRET=
QRIS_EXPIRY_MINUTES=
```

### Panduan README
- Satu kalimat: QR Order Meja adalah aplikasi pemesanan makanan lewat QR meja dengan pembayaran QRIS dan layar serta printer dapur.
- Screenshot asli halaman menu, pembayaran QRIS, dan layar dapur (hanya yang sudah ada di proyek).
- Fitur utama sama dengan daftar "Yang Dikerjakan" di Bab 2.
- Cara menjalankan lokal dalam 3 sampai 5 langkah: salin `.env.example`, isi variabel, build frontend (`npm install` lalu `npm run build`), jalankan migrasi dan seed akun staf (`laravel migrate`), lalu jalankan server (`cargo run` atau binary hasil `cargo build --release`); plus cara menguji pembayaran SumoPod sandbox dan memasang Chrome `--kiosk-printing` di perangkat dapur.
- Daftar variabel lingkungan dari `.env.example` dan cara deploy binary Laravel for Rust ke server dengan disk persisten. Tanpa emoji, deretan badge, atau klaim "production-ready".
