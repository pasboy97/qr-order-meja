# QR Order Meja: Tahapan Pengerjaan

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 11. Tahapan Pengerjaan & Daftar Tugas

### Tahap 1: Fondasi Proyek, UI/UX, & Semua Halaman (Dummy Data)
*Tujuan: Membangun seluruh antarmuka visual secara 100% lengkap dan responsif menggunakan data dummy sebelum menyentuh database.*
- [x] **Task 1.1 (Foundations & Design System)**: Setup proyek Laravel for Rust (`laravel new --rust`) dengan SQLite, Inertia + React + TypeScript + Tailwind CSS dan Lucide (`lucide-react`); pasang token warna biru #2563EB beserta skala 50 sampai 900, font Plus Jakarta Sans, dan komponen dasar (tombol, input, kartu, tab, badge status).
- [x] **Task 1.2 (Layout & Navigasi)**: Buat Layout Pelanggan (header meja, tombol keranjang melayang) dan Layout Staf (bilah atas Dapur, Menu, Meja, Keluar) sesuai Bab 7.
- [x] **Task 1.3 (Menu & Keranjang `/m/:tokenMeja`)**: Tab kategori, kartu menu dengan 8 menu dummy Bab 9, keranjang dengan plus minus, total rupiah, state "Habis", dan keranjang kosong.
- [x] **Task 1.4 (Pembayaran & Status `/pesanan/:kode`)**: Tampilan QR placeholder, nominal, hitung mundur, dan semua status (menunggu_pembayaran, dibayar, diproses, siap, kedaluwarsa) dengan data dummy `QRM-250115-K7M2`.
- [x] **Task 1.5 (Login `/masuk`)**: Formulir email dan password dengan state error dan loading.
- [x] **Task 1.6 (Layar Dapur `/dapur`)**: Tiga kolom Baru, Diproses, Siap dengan kartu pesanan dummy, tombol "Mulai Proses" dan "Tandai Siap", penanda koneksi, tampilan kosong, dan CSS cetak tiket 80mm.
- [x] **Task 1.7 (Kelola Menu `/admin/menu`)**: Tabel menu dummy, formulir tambah dan ubah, saklar tersedia, tombol hapus dengan konfirmasi.
- [x] **Task 1.8 (Kelola Meja `/admin/meja`)**: Daftar meja dummy, tambah, nonaktifkan, dan tampilan QR meja siap cetak.

### Tahap 2: Database & Logika Backend
*Tujuan: Hidupkan seluruh fitur dengan SQLite sesuai Bab 10, ganti semua data dummy dengan data nyata.*
- [x] **Task 2.1 (Database & Seed)**: Buat skema tabel `pengguna`, `sesi`, `meja`, `menu`, `pesanan`, `item_pesanan`, `pembayaran` dari Bab 10 lewat migrasi Laravel for Rust, jalankan migrasi, dan seed akun staf dari `ADMIN_EMAIL` dan `ADMIN_PASSWORD`.
- [x] **Task 2.2 (Login Staf)**: Rute `POST /api/masuk` dan `POST /api/keluar`, sesi di tabel `sesi`, bcrypt, batas 5 percobaan per 15 menit, dan penjaga akses untuk `/dapur` dan `/admin/*`.
- [x] **Task 2.3 (Kelola Menu & Meja)**: CRUD `/api/admin/menu` dan `/api/admin/meja` dengan validasi Bab 6 modul E, token meja acak 8 karakter, dan pembuatan QR meja dengan crate `qrcode`.
- [x] **Task 2.4 (Menu Digital & Order via QR)**: Halaman `/m/:tokenMeja` memuat menu dari tabel `menu`; `POST /api/pesanan` menghitung total di server, membuat kode `QRM-YYMMDD-XXXX`, dan menerapkan rate limit 10 per menit.
- [x] **Task 2.5 (Layar Dapur & Cetak)**: `GET /api/dapur/stream` (SSE), `PATCH /api/dapur/pesanan/:id/status` dengan urutan status yang hanya maju, pencetakan tiket sekali per pesanan lewat kolom `dicetakPada`, dan `GET /api/pesanan/:kode/stream` untuk status pelanggan.

### Tahap 3: Integrasi QRIS, Uji, & Deploy
*Tujuan: Menyambungkan pembayaran QRIS SumoPod Managed Payment, menguji seluruh alur, dan merilis aplikasi.*
- [x] **Task 3.1 (QRIS SumoPod)**: Buat pembayaran `POST /api/v1/payments` (`payment_method_type_code: "QRIS"`, `order_id` = kode pesanan, header `X-Api-Key`) saat `POST /api/pesanan` dan simpan ke tabel `pembayaran`; endpoint `POST /api/sumopod/notifikasi` dengan verifikasi tanda tangan/secret sesuai dokumentasi SumoPod, pencocokan nominal, pemrosesan idempoten, dan pemetaan status lunas menjadi `dibayar` serta kedaluwarsa/dibatalkan/gagal menjadi `kedaluwarsa`; variabel `SUMOPOD_API_KEY`, `SUMOPOD_BASE_URL`, `SUMOPOD_WEBHOOK_SECRET`, `QRIS_EXPIRY_MINUTES`.
- [ ] **Task 3.2 (Uji Alur & Perbaikan)**: Uji satu per satu: scan QR meja, menu interaktif, pembayaran QRIS (sandbox SumoPod), tiket di `/dapur` dan cetak, serta kelola menu dan meja; perbaiki error dan tampilan responsif.
- [x] **Task 3.3 (Bersih-bersih Kode)**: Hapus TODO, kode mati, log debug, dan data dummy dari Tahap 1; pastikan tidak ada kunci rahasia di kode; jalankan lint dan typecheck (Rust dan TypeScript).
- [x] **Task 3.4 (README)**: Tulis README.md sesuai Panduan README di Bab 10.
- [ ] **Task 3.5 (Build & Deploy)**: Build production (`cargo build --release` + build frontend), deploy binary ke server dengan disk persisten, atur `APP_URL` dan URL webhook di dashboard SumoPod Managed Payment, serta siapkan Chrome `--kiosk-printing` di perangkat dapur.

## 12. Revisi ESB

*Tujuan: Menyesuaikan pengalaman pelanggan dan operasional dengan acuan ESB Order, tanpa mengubah alur status pesanan yang sudah ada.*

- [x] **Task 12.1 (Modifier Menu)**: Tabel `grup_modifier` dan `opsi_modifier`, CRUD admin per menu, validasi wajib/maks pilih, snapshot modifier pada item pesanan, serta tampilan modifier di dapur, kasir, open bill, dan cetak tiket.
- [x] **Task 12.2 (Foto Menu)**: Kolom `foto`, unggah gambar ke disk `public`, tampilan foto di admin, kartu menu pelanggan, dan modal detail dengan placeholder bila kosong.
- [x] **Task 12.3 (Tampilan Pelanggan)**: Banner toko dan nomor meja, jam buka, pencarian, tab kategori horizontal, bagian Paling Laris, grid dua kolom, modal modifier, catatan per item, dan stepper jumlah di kartu.
- [x] **Task 12.4 (Checkout & Biaya)**: Checkout dengan edit item, Menu Terkait, info pelanggan opsional, subtotal, pajak PB1, service charge, dan total server-side. Pengaturan toko tersedia di `/admin/pengaturan`.
- [x] **Task 12.5 (Pembayaran)**: Ringkasan biaya yang bisa dibuka, info pelanggan tersimpan, dan QRIS tetap berjalan seperti sebelumnya.
- [x] **Task 12.6 (Kasir Open Bill)**: Form menu kasir memakai modal modifier yang sama dan mengirim snapshot modifier ke pesanan bill.
- [x] **Task 12.7 (Seed & Uji)**: Seeder modifier contoh untuk Kopi Susu Gula Aren dan Nasi Goreng Kampung, uji pesanan pelanggan dengan modifier, open bill dengan modifier dan biaya, CRUD modifier, serta unggah foto.
- [x] **Task 12.8 (Dokumentasi)**: README dan TASKS diperbarui. Promo, voucher, dan loyalty dicatat sebagai rencana berikutnya.
