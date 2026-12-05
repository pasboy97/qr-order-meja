# QR Order Meja: Halaman dan Navigasi

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 3. Daftar Halaman & Struktur Menu
### A. Area Pelanggan (Tanpa Login)
- `/m/:tokenMeja` (Menu & Keranjang): nomor meja otomatis terisi dari QR, tab kategori, kartu menu (foto, nama, deskripsi, harga, tombol tambah), keranjang dengan ubah jumlah dan total, serta tombol "Kirim Pesanan & Bayar".
- `/pesanan/:kode` (Pembayaran & Status Pesanan): QR QRIS, nominal, hitung mundur masa berlaku, lalu status pesanan (menunggu pembayaran, dibayar, diproses, siap, kedaluwarsa) yang diperbarui otomatis.

### B. Area Staf (Login)
- `/masuk` (Login Staf): formulir email dan password.
- `/dapur` (Layar Dapur): tiga kolom pesanan (Baru, Diproses, Siap), tombol ubah status, dan pencetakan tiket otomatis.
- `/admin/menu` (Kelola Menu): daftar menu, tambah, ubah, hapus, dan saklar tersedia/habis.
- `/admin/meja` (Kelola Meja): daftar meja, tambah, ubah nama, nonaktifkan, dan tampilan QR meja yang bisa dicetak.

## 7. Alur Navigasi & Arsitektur Layout

### Arsitektur Layout (Persisten)
- **Layout Pelanggan**: header ringkas berisi nama restoran dan nama meja, isi halaman, tombol keranjang melayang di bagian bawah layar HP. Tanpa menu navigasi lain dan tanpa footer.
- **Layout Staf**: bilah atas dengan tautan Dapur, Menu, Meja, dan tombol Keluar. Halaman `/dapur` memakai tampilan layar penuh tiga kolom.

### Bagan Alur (Flowchart)
```mermaid
flowchart TD
    A[Pelanggan scan QR meja] --> B["/m/:tokenMeja Menu & Keranjang"]
    B --> C[Kirim Pesanan & Bayar]
    C --> D["/pesanan/:kode QR QRIS"]
    D --> E{QRIS dibayar dalam 15 menit?}
    E -- Tidak --> F[Status kedaluwarsa]
    E -- Ya --> G[SumoPod kirim webhook]
    G --> H[Status dibayar]
    H --> I["/dapur kartu Baru + tiket tercetak"]
    I --> J[Staf: Diproses]
    J --> K[Staf: Siap]
    K --> L[Pelanggan melihat status Siap]
```
