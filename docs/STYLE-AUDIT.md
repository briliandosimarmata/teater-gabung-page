# Koreksi kesesuaian mockup — v2.0.1

Penyempurnaan interaksi 19 Oktober 2026 menambahkan kategori URL, navigasi kembali, status hasil, aksesibilitas dialog/menu, dan pemulihan editor. Deklarasi CSS desain asli, margin utama, font, dan seluruh aset sumber tetap dipertahankan; aturan tambahan terbatas pada kontrol/status baru dan area sentuh. Lihat [audit UI/UX](UI-UX-AUDIT.md) dan [hasil verifikasi](TESTING.md).

Audit lanjutan ukuran kontrol/motion, juga pada 19 Oktober 2026, menyesuaikan deklarasi ukuran kontrol dengan persetujuan pengguna: label 13–16 px, target nyata minimum 44 px, tombol utama minimum 48 px, dan hamburger pada ≤1024 px. Perluasan target melalui pseudo-element dihapus untuk memperbaiki intersepsi klik logo tablet. Hero langsung tampil dengan animasi teks singkat; menu/lightbox dan feedback kontrol memakai transisi CSS yang menghormati reduced motion. Ketentuan margin, font, aset dan komposisi di bawah tetap menjadi acuan. Klaim kesamaan CSS byte-per-byte pada serah terima awal merupakan catatan historis sebelum penyempurnaan ini.

Audit menggunakan mockup final beranda, slider desktop/ponsel, enam jenis detail, arsip, prestasi, CMS, serta tangkapan publikasi versi pertama. Revisi font UI konsisten dan penghapusan admin publik tetap berlaku.

| Bagian | Koreksi |
|---|---|
| Header | Ukuran logo, navigasi aktif cokelat, menu tanpa kotak kontak tambahan, hamburger kiri dan identitas di tengah pada ponsel |
| Hero | Foto digeser ke sisi visual agar subjek lebih terlihat, gradient terarah, judul lebih tegas, tombol cokelat dan tombol sekunder berbingkai |
| Mengenal | Garis aksen dan empat simbol bidang seni dengan pembatas kolom |
| Karya | Filter berbentuk pil, label contoh di bawah pengarang, panah kanan, pembatas tipis; tombol slider di kiri dan tautan arsip di kanan |
| Prestasi | Piala/medali berisi, dua kolom pada beranda, daftar lengkap pada arsip, tanpa tahun kosong berupa tanda pisah |
| Kontak | Simbol narahubung/lokasi/komunitas, garis aksen, pembatas kolom, sosial berada bersama informasi kontak |
| Detail | Badge di bawah byline, crop gambar per jenis karya, puisi/lakon terpusat, tanda BABAK dan arahan panggung, tombol kembali di akhir, pemberitahuan contoh setelah karya |
| Musik | Panel navy dengan gelombang, ikon putar, dan keadaan kosong yang jelas; pemutar asli hanya untuk URL valid |
| Gambar | Tombol perbesar bundar navy; viewer tetap memakai gambar utuh |
| CMS | Logo, sidebar navy, status aktif cokelat, thumbnail, label kolom, area unggahan dan pratinjau sampul |

Seluruh teks profil/karya/prestasi/kontak, slug, urutan data CMS, dan aturan akses dipertahankan. Font UI tetap Plus Jakarta Sans; serif khusus judul/isi detail.

Versi VPS mempertahankan CSS, aset, font, isi konten bawaan dan seluruh ketentuan visual v2.0.1. Adapter runtime/autentikasi berubah; hasil verifikasi versi VPS dicatat terpisah pada [TESTING.md](TESTING.md). Hasil pengujian Worker lama bukan bukti kelulusan Next.js/SQLite/Docker baru.

Audit CMS mobile 19 Oktober 2026 memperbarui navigasi, dropdown, pemilih media dan backup/restore tanpa mengubah komposisi publik, aset atau font. Lihat [temuan dan keputusan](CMS-MOBILE-AUDIT.md).
