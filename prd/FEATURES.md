# QR Order Meja: Alur Kerja dan Fitur

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 6. Alur Kerja dan Fitur Utama

### A. Order Makanan via Scan QR Meja
1. **Cara Kerja**:
   - Pelanggan memindai QR di meja, lalu halaman `/m/:tokenMeja` terbuka dengan nama meja tampil di header.
   - Pelanggan memilih menu (lihat modul B), lalu menekan "Kirim Pesanan & Bayar".
   - Sistem membuat pesanan berstatus `menunggu_pembayaran` dan membuka `/pesanan/:kode`.
2. **Aturan Sistem**:
   - Token meja berupa 8 karakter acak huruf kecil dan angka; token tidak ditebak dari nomor meja.
   - Kode pesanan berformat `QRM-YYMMDD-XXXX` (XXXX: 4 karakter acak huruf besar dan angka), contoh `QRM-250115-K7M2`.
   - Server menghitung ulang harga dan total dari tabel `menu`; harga dari browser diabaikan. Menu yang tidak tersedia atau meja nonaktif menolak pesanan dengan pesan jelas.
   - Jumlah per item 1 sampai 20, maksimal 30 baris item berbeda, keranjang kosong tidak bisa dikirim.
3. **Kriteria Penerimaan**:
   - Saat QR meja dipindai, maka halaman menu terbuka dengan nama meja yang benar.
   - Saat token meja tidak dikenal atau meja nonaktif, maka tampil pesan "Meja tidak ditemukan. Minta bantuan staf." dan menu tidak bisa dipesan.
   - Saat pesanan dikirim, maka pelanggan masuk ke `/pesanan/:kode` dengan kode pesanan tampil.

### B. Menu Digital Interaktif
1. **Cara Kerja**:
   - Menu tampil per kategori dengan tab kategori; pelanggan menekan tab untuk memfilter.
   - Tombol "Tambah" memasukkan menu ke keranjang; tombol plus dan minus mengubah jumlah, dan total harga berubah langsung.
2. **Aturan Sistem**:
   - Menu berstatus habis tetap tampil dengan label "Habis" dan tombol tambah nonaktif.
   - Harga ditampilkan format rupiah, contoh `Rp28.000`.
   - Isi keranjang disimpan di browser per token meja, agar tidak hilang saat halaman dimuat ulang.
3. **Kriteria Penerimaan**:
   - Saat tab kategori dipilih, maka hanya menu kategori itu yang tampil.
   - Saat jumlah item diubah, maka total di keranjang langsung menyesuaikan.
   - Saat menu berstatus habis, maka tombol tambah tidak bisa ditekan.

### C. Terhubung ke Printer Dapur (Kitchen Display)
1. **Cara Kerja**:
   - Layar dapur `/dapur` terbuka di perangkat dapur dan menerima pesanan baru secara langsung tanpa muat ulang.
   - Setelah pembayaran terkonfirmasi, kartu pesanan muncul di kolom "Baru" dan tiket otomatis dicetak ke printer dapur.
   - Staf menekan "Mulai Proses" (pindah ke Diproses) lalu "Tandai Siap" (pindah ke Siap).
2. **Aturan Sistem**:
   - Hanya pesanan berstatus `dibayar`, `diproses`, dan `siap` yang tampil; urutan dari yang paling lama.
   - Tiket berisi kode pesanan, nama meja, jam pesan, daftar item beserta jumlah, dan dicetak tepat sekali per pesanan (dicatat di kolom `dicetakPada`).
   - Urutan status hanya maju: `dibayar` ke `diproses` ke `siap`; tidak bisa mundur atau melompat.
   - Bila koneksi layar dapur terputus, tampil penanda "Terputus, menyambung ulang" dan data dimuat ulang saat tersambung kembali.
3. **Kriteria Penerimaan**:
   - Saat pembayaran terkonfirmasi, maka kartu pesanan muncul di kolom Baru dalam 5 detik tanpa muat ulang.
   - Saat pesanan baru muncul, maka tiket tercetak satu kali meskipun layar dapur dibuka di dua perangkat atau dimuat ulang.
   - Saat staf menekan "Tandai Siap", maka status di halaman `/pesanan/:kode` pelanggan berubah menjadi siap.

### D. Pembayaran Mandiri Menggunakan QRIS
1. **Cara Kerja**:
   - Saat pesanan dikirim, server membuat tagihan QRIS ke SumoPod Managed Payment dan halaman `/pesanan/:kode` menampilkan QR, nominal, dan hitung mundur.
   - Pelanggan membayar lewat aplikasi bank atau dompet digital.
   - SumoPod mengirim webhook ke server, status berubah menjadi `dibayar`, dan halaman pelanggan menampilkan "Pembayaran diterima" tanpa muat ulang.
2. **Aturan Sistem**:
   - Webhook SumoPod wajib diverifikasi sesuai dokumentasi SumoPod Managed Payment (tanda tangan/secret webhook dari dashboard) dan nominal pada webhook harus sama dengan nominal tersimpan; `order_id` pada webhook adalah kode pesanan.
   - Webhook diproses idempoten: hanya pesanan `menunggu_pembayaran` yang bisa berubah ke `dibayar`; webhook ganda tidak memproses dua kali.
   - Status pembayaran SumoPod "paid" (lunas) menjadi `dibayar`; status kedaluwarsa/dibatalkan/gagal menjadi `kedaluwarsa`. Nama status persis mengikuti dokumentasi SumoPod Managed Payment.
   - Bila pembuatan tagihan QRIS gagal, pesanan tidak disimpan dan pelanggan melihat pesan "QRIS belum bisa dibuat. Coba kirim pesanan lagi."
3. **Kriteria Penerimaan**:
   - Saat QRIS dibayar, maka status halaman pelanggan berubah ke dibayar dan pesanan muncul di layar dapur.
   - Saat notifikasi dengan tanda tangan salah diterima, maka ditolak dan status pesanan tidak berubah.
   - Saat 15 menit lewat tanpa pembayaran, maka status menjadi kedaluwarsa dan QR tidak lagi ditampilkan.

### E. Login Staf, Kelola Menu, dan Kelola Meja
1. **Cara Kerja**:
   - Staf masuk di `/masuk`, lalu bisa membuka `/dapur`, `/admin/menu`, dan `/admin/meja`.
   - Di `/admin/menu`, staf menambah, mengubah, menghapus menu, dan menyalakan atau mematikan status tersedia.
   - Di `/admin/meja`, staf menambah meja, menonaktifkannya, dan mencetak QR meja (berisi alamat `APP_URL/m/:tokenMeja`).
2. **Aturan Sistem**:
   - Menu wajib punya nama, kategori, dan harga bilangan bulat rupiah lebih dari 0; deskripsi dan URL foto opsional.
   - Nama meja wajib dan unik. Meja yang pernah dipakai pesanan hanya bisa dinonaktifkan, tidak dihapus; menu yang pernah dipesan juga hanya bisa dihapus dari daftar tampil (disembunyikan lewat status habis) agar riwayat pesanan tetap utuh.
   - Login dibatasi 5 percobaan gagal per 15 menit per alamat IP.
3. **Kriteria Penerimaan**:
   - Saat staf mengubah harga menu, maka pesanan baru memakai harga baru dan pesanan lama tetap memakai harga saat dipesan.
   - Saat pengunjung tanpa login membuka `/dapur` atau `/admin/*`, maka diarahkan ke `/masuk`.
   - Saat staf menekan cetak di `/admin/meja`, maka QR meja tercetak dengan nama meja di bawahnya.
