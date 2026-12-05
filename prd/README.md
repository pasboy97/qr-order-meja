# QR Order Meja: Peta Dokumen PRD

PRD ini dipecah per bagian supaya AI coding agent cukup membaca file yang dibutuhkan untuk tugas yang sedang dikerjakan, tidak selalu seluruh dokumen. Letakkan folder `prd/` di root proyek.

## Cara pakai

1. Salin isi START.md ke AI coding agent untuk memulai.
2. Minta agent mengerjakan task satu per satu dari prd/TASKS.md dan membaca file lain hanya saat dibutuhkan (lihat tabel).
3. Bila memakai AGENTS.md, tambahkan aturan: "Baca prd/README.md lebih dulu, lalu hanya file PRD yang relevan dengan task."

## Isi folder

| File | Isi | Baca saat |
|---|---|---|
| OVERVIEW.md | Ringkasan, Cakupan, dan Hak Akses (Bab 1, 2, 5) | di awal proyek dan saat ragu sebuah fitur termasuk cakupan atau tidak |
| PAGES.md | Halaman dan Navigasi (Bab 3, 7) | saat membuat halaman/layar, rute, menu, atau layout |
| DESIGN.md | Desain UI/UX dan Copy (Bab 4, 9) | saat mengerjakan tampilan, komponen, warna, teks, atau data dummy |
| FEATURES.md | Alur Kerja dan Fitur (Bab 6) | saat mengerjakan logika fitur, aturan bisnis, status, dan validasi |
| TECH.md | Fondasi Teknis dan Kebutuhan Non-Fungsional (Bab 8, 10) | saat menyentuh database, API, autentikasi, keamanan, performa, atau deploy |
| TASKS.md | Tahapan Pengerjaan (Bab 11) | selalu, untuk memilih task berikutnya dan mencentang task yang selesai |
| START.md | Starter Prompt (Bab 12) | sekali di awal: salin isinya ke AI coding agent untuk mulai |

Nomor bab (mis. "Bab 3" atau "Task 1.2") tetap sama dengan PRD lengkap dan tertulis di heading tiap file.
Aturan bisnis (status, validasi, angka) mengikuti FEATURES.md. Bila ada perbedaan antar file, FEATURES.md yang dipakai.
