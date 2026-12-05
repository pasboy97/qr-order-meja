# QR Order Meja: Ringkasan, Cakupan, dan Hak Akses

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 1. Ringkasan & Tujuan Aplikasi
- **Nama Aplikasi**: QR Order Meja
- **Penjelasan Singkat**: Pelanggan scan QR di meja, memilih menu di HP, membayar dengan QRIS, lalu pesanan langsung muncul di layar dapur dan tercetak di printer dapur, tanpa perlu memanggil pelayan.
- **Masalah yang Diselesaikan**:
  - Pelanggan menunggu pelayan hanya untuk memesan atau meminta daftar menu.
  - Pesanan yang ditulis tangan sering salah catat atau terlambat sampai ke dapur.
  - Pembayaran di kasir membuat antrean saat jam ramai.
  - Daftar menu cetak sulit diperbarui saat menu habis atau harga berubah.
- **Pengguna Aplikasi**:
  - Pelanggan (tanpa login): scan QR meja, melihat menu, memesan, dan membayar QRIS sendiri.
  - Staf restoran (login): mengelola menu dan meja, memantau layar dapur, dan mengubah status pesanan.
- **Target Keberhasilan**:
  - Pelanggan baru bisa mengirim pesanan dalam waktu rata-rata di bawah 3 menit sejak QR dipindai (asumsi).
  - Tiket pesanan muncul di layar dapur dalam 5 detik setelah pembayaran QRIS terkonfirmasi (asumsi).
  - Setiap pesanan yang sudah dibayar tercetak tepat satu kali di printer dapur (asumsi).

## 2. Batasan Pembuatan Sistem (Versi Awal MVP)
### Yang Dikerjakan:
- Order makanan via scan QR meja: setiap meja punya QR unik yang membuka menu dengan nomor meja sudah terisi, lalu pelanggan mengirim pesanan.
- Menu digital interaktif: daftar menu per kategori, filter kategori, tambah ke keranjang, ubah jumlah, dan total harga yang berubah langsung.
- Terhubung langsung ke printer dapur (kitchen display): halaman layar dapur yang menerima pesanan baru secara langsung dan mencetak tiket pesanan ke printer dapur.
- Pembayaran mandiri menggunakan QRIS: pelanggan menerima QR pembayaran, membayar dari aplikasi bank atau dompet digital, dan status pesanan berubah otomatis setelah pembayaran terkonfirmasi.
- Login staf, kelola menu, dan kelola meja (termasuk cetak QR meja): mutlak diperlukan agar menu digital dan QR meja bisa dibuat dan diperbarui, serta agar layar dapur tidak terbuka untuk umum.

### Yang Tidak Dikerjakan di Versi Awal:
- Tanpa login atau registrasi pelanggan.
- Semua fitur di luar daftar Yang Dikerjakan.

### Asumsi & Pertanyaan Terbuka:
- **Asumsi**:
  - Penyedia pembayaran QRIS yang dipakai adalah SumoPod Managed Payment (API `POST /api/v1/payments` dengan header `X-Api-Key`, `payment_method_type_code: "QRIS"`; sandbox `https://api-pay-sandbox.sumopod.com`, mode Live setelah Register for Live Access di dashboard SumoPod). Keputusan pemilik proyek 2026-12-05.
  - Pesanan masuk ke dapur hanya setelah QRIS dibayar (bayar dulu, masak kemudian).
  - QR pembayaran berlaku 15 menit; lewat dari itu pesanan berstatus kedaluwarsa dan pelanggan harus memesan ulang.
  - Total pesanan adalah jumlah harga menu saja, tanpa pajak, biaya layanan, atau diskon.
  - Satu akun staf bersama dipakai untuk halaman admin dan layar dapur; akun dibuat saat instalasi.
  - Jumlah per item 1 sampai 20, dan satu pesanan maksimal 30 baris item berbeda.
  - Foto menu diisi lewat alamat gambar (URL); bila kosong, tampil placeholder netral.
- **Pertanyaan Terbuka**:
  - (Terjawab 2026-12-05) Penyedia QRIS adalah SumoPod Managed Payment, bukan Midtrans.
  - (Terjawab 2026-12-05) Stack adalah Laravel for Rust (framework resmi Laravel untuk Rust, berbasis Axum/Tokio) dengan SQLite, sesuai Bab 10. Node.js hanya dipakai untuk build frontend (Vite) bila memakai Inertia.
  - Apa merek dan tipe printer dapur (mis. printer thermal 80mm) dan apakah terpasang di perangkat dapur lewat USB atau jaringan?

## 5. Pembagian Hak Akses Pengguna
| Menu / Halaman | Pelanggan (Tanpa Login) | Staf (Login) |
| :--- | :---: | :---: |
| `/m/:tokenMeja` Menu & Keranjang | Ya | Ya |
| `/pesanan/:kode` Pembayaran & Status | Ya (dengan kode pesanan) | Ya |
| `/masuk` Login Staf | Ya | Ya |
| `/dapur` Layar Dapur | Tidak | Ya |
| `/admin/menu` Kelola Menu | Tidak | Ya |
| `/admin/meja` Kelola Meja | Tidak | Ya |
