# QR Order Meja: Desain UI/UX dan Copy

> Bagian dari PRD QR Order Meja. Peta semua file ada di README.md.

## 4. Pedoman UI/UX & Design System
- **Skema Warna**: warna primer #2563EB (tombol utama, tab aktif, tautan, cincin fokus), teks di atasnya #FFFFFF.
  - Skala biru: 50 #EFF6FF, 100 #DBEAFE, 200 #BFDBFE, 300 #93C5FD, 400 #60A5FA, 500 #3B82F6, 600 #2563EB (primer), 700 #1D4ED8 (hover), 800 #1E40AF, 900 #1E3A8A.
  - Netral dengan sedikit tint biru: latar #F8FAFC, permukaan #FFFFFF, garis #E2E8F0, teks utama #0F172A, teks sekunder #475569.
  - Warna status saja: sukses #16A34A, peringatan #D97706, error #DC2626.
- **Tipografi**: Plus Jakarta Sans untuk heading dan body. Body 16px dengan line-height 1.6, H1 desktop 40px, H1 HP 28px, judul kartu 18px.
- **Aturan Komponen**: radius tombol dan input 8px, kartu 12px, bayangan halus tunggal pada kartu, tombol tanpa bayangan, hover hanya pada elemen yang bisa diklik. Area sentuh minimal 44px karena dipakai di HP.
- **Nuansa & Vibe**: rapi dan cepat dibaca seperti daftar menu restoran di meja, dengan harga dan tombol tambah selalu terlihat tanpa menggulir jauh.
- **Gambar & Aset**: foto menu dari URL yang diisi staf; bila kosong tampil placeholder netral abu-abu bertuliskan "Foto belum tersedia". Ikon dari Lucide. Setiap foto menu memakai alt berisi nama menu.
- **Larangan UI**:
  - Tidak memakai gradien ungu-biru, gradien teks, atau glow neon.
  - Tidak menambah warna aksen kedua; biru #2563EB saja, warna lain hanya untuk status.
  - Tidak memakai emoji atau ikon sparkle sebagai ikon menu atau fitur.
  - Tidak menyusun kategori atau informasi sebagai tiga kartu identik beraturan tanpa isi nyata.
  - Setiap tombol dan input punya state hover, fokus terlihat, aktif, nonaktif, loading, kosong, dan error.
  - Animasi (mis. tiket baru muncul di dapur) wajib punya fallback `prefers-reduced-motion` yang tampil statis.
  - Tidak membuat dashboard atau grafik palsu dari kotak kosong.

## 9. Panduan Bahasa, Copywriting, & Data Dummy
- **Gaya Bahasa**: ramah, singkat, dan langsung ke tindakan, memakai kata "Anda".
- **Larangan Copywriting**:
  - Jangan pakai kata pengisi seperti "revolusioner", "seamless", atau "pengalaman terbaik".
  - Jangan pakai em-dash atau en-dash di teks UI.
  - Jangan pakai testimoni, logo "dipercaya oleh", atau angka pengguna karangan.
  - Jangan pakai Lorem Ipsum atau nama generik seperti John Doe.
  - Pesan error wajib menyebut apa yang terjadi dan langkah berikutnya, bukan "Terjadi kesalahan".
- **Contoh Teks Kunci**:
  - Header menu: "Meja 7, silakan pilih menu".
  - Tombol utama: "Kirim Pesanan & Bayar".
  - Keranjang kosong: "Keranjang masih kosong. Pilih menu dulu."
  - Menu habis: "Habis".
  - Menunggu bayar: "Scan QR ini dengan aplikasi bank atau dompet digital. Berlaku sampai 14:45."
  - Sukses bayar: "Pembayaran diterima. Pesanan Anda sedang diteruskan ke dapur."
  - Status siap: "Pesanan siap, pelayan segera mengantar ke Meja 7."
  - Kedaluwarsa: "Waktu pembayaran habis. Silakan pesan lagi."
  - Error meja: "Meja tidak ditemukan. Minta bantuan staf."
  - Layar dapur kosong: "Belum ada pesanan masuk."
- **Instruksi Data Dummy**: JANGAN PERNAH MENGGUNAKAN "Lorem Ipsum". Gunakan data berbahasa Indonesia:
  - Menu: Nasi Goreng Kampung Rp28.000, Mie Goreng Seafood Rp30.000, Ayam Bakar Madu Rp35.000 (kategori Makanan); Tahu Crispy Rp15.000, Pisang Goreng Keju Rp16.000 (Camilan); Es Teh Manis Rp8.000, Es Jeruk Peras Rp12.000, Kopi Susu Gula Aren Rp18.000 (Minuman).
  - Meja: Meja 1 sampai Meja 12, token contoh `k3m9x2ab`.
  - Pesanan: `QRM-250115-K7M2`, Meja 7, 2 Nasi Goreng Kampung dan 2 Es Teh Manis, total Rp72.000.
  - Akun staf contoh: `staf@restoranku.test`.
