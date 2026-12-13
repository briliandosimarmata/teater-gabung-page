# Audit CMS mobile dan cadangan website — 19 Oktober 2026

## Temuan dan keputusan

| Temuan | Dampak | Implementasi |
|---|---|---|
| Menu berada di atas formulir panjang | Admin harus menggulir ke atas untuk berpindah bagian | Header tetap 56 px ditambah safe area pada layar ≤820 px; drawer seluruh bagian, identitas admin dan Keluar. Sidebar desktop tetap terjangkau. |
| Perpindahan bagian kurang jelas | Posisi scroll lama dan perubahan formulir dapat membingungkan | Fokus dan scroll ke judul bagian baru, URL `?bagian=…`, dialog Simpan & lanjutkan / Buang perubahan / Tetap di sini. Simpan gagal mempertahankan editor. |
| Dropdown native mengikuti tampilan sistem operasi | Pilihan jenis/status berbeda secara visual antar browser | Radix Select dengan CSS proyek, font lokal, trigger 48 px, opsi minimal 44 px, portal, keyboard dan error aksesibel. |
| Daftar file panjang dalam dropdown | Sulit mencari gambar yang dimaksud | Dialog pustaka dengan thumbnail/PDF, pencarian nama dan pagination 24 file, menyaring format yang sesuai. |
| Tombol simpan jauh di akhir formulir | Admin harus mencari aksi utama | Bar simpan tetap di ponsel, ruang bawah formulir dan safe area, disembunyikan saat keyboard virtual mempersempit viewport. |
| JSON cadangan hanya metadata | Gambar tidak ikut dapat dipulihkan | Backup ZIP website dan restore dengan validasi, peninjauan jumlah konten, konfirmasi serta cadangan pengaman otomatis. |

Header mobile memakai posisi `fixed`, dengan ruang yang disisihkan pada layout. Pengujian menemukan browser dapat menggeser scroll ketika memfokuskan tombol pada header `sticky`; posisi tetap menghindari perilaku tersebut. Menutup drawer mengembalikan fokus tanpa mengubah posisi scroll. Navigasi section memakai replaceState agar tidak memenuhi riwayat browser.

## Pembanding dan interaksi

[Shopify Navigation](https://shopify.dev/docs/apps/design/navigation) menempatkan navigasi aplikasi pada sidebar desktop dan header mobile. Pola ini mendukung pilihan navigasi yang tetap terjangkau, tanpa menyita bagian bawah layar yang diperlukan formulir. [WordPress Administration Screens](https://wordpress.org/documentation/article/administration-screens/) memisahkan navigasi admin dan area kerja; CMS ini mempertahankan pemisahan tersebut dengan jumlah bagian yang lebih ringkas. Ini perbandingan pola dari dokumentasi resmi, bukan klaim pengujian langsung dashboard akun Shopify/WordPress.

[Radix Select](https://www.radix-ui.com/primitives/docs/components/select) dan [Dialog](https://www.radix-ui.com/primitives/docs/components/dialog) menyediakan perilaku keyboard, portal dan pengelolaan fokus. Tampilan memakai CSS dan warna proyek sendiri. Date/file picker tetap mengikuti perangkat karena fungsinya bergantung pada sistem operasi.

Transisi singkat 180 ms digunakan pada drawer/dialog/dropdown; `prefers-reduced-motion` mematikannya. CMS tidak memakai animasi pembuka yang menunda pekerjaan admin. Prioritas interaksi adalah perpindahan jelas, akses menu, validasi dan status proses.

## Kontrak backup dan pemulihan

ZIP `formatVersion:1`, kompatibilitas `cms-v1`, berisi `manifest.json`, `content.json`, `media/<key>` dan `assets/images/<file>`. Seluruh karya/prestasi, termasuk draf, pengaturan, unggahan terdaftar yang belum terpakai, PDF dan gambar bawaan ikut. Manifest mencatat SHA-256, ukuran dan jumlah. Tautan eksternal tetap sebagai tautan; server tidak mengambil URL eksternal.

ZIP tidak berisi database, akun, sesi, password, `.env`, source, atau konfigurasi hosting. Pengaturan website adalah pengaturan CMS. Aset bawaan harus cocok dengan versi aplikasi yang terpasang; restore tidak menulis ke public/build dan tidak menerima unggahan SVG bebas. Backup ini berbeda dari backup fisik operator yang membawa database beserta akun.

Restore mengganti isi website aktif, mempertahankan admin/sesi, memvalidasi ulang revisi konten dan mengganti token generasi CMS. Tab lama wajib dimuat ulang sebelum mutasi berikutnya. Media dengan key yang sudah ada tetapi byte berbeda mendapat UUID baru, lalu referensinya disesuaikan. File lama dipertahankan di disk; hanya file yang tercatat dalam pustaka aktif dapat dibaca melalui route media. Tidak ada penghapusan otomatis yang berisiko menghilangkan berkas yang masih dibutuhkan. Orphan setelah proses terhenti dapat diperiksa operator sebelum pembersihan manual.

Proses berat berjalan di worker dengan koneksi SQLite khusus. Snapshot internal memakai SQLite backup API dan writer lock, lalu dihapus. Penulisan CMS ditahan singkat dengan 423 saat snapshot/penerapan; pembacaan publik tetap tersedia. Isi DB diganti dalam satu transaksi. Kegagalan sebelum commit menghapus file baru yang dipasang pada operasi tersebut. Commit status sukses ada dalam transaksi yang sama dengan konten. Proses terputus ditandai gagal ketika aplikasi kembali menerima request admin.

Batas: ZIP 1 GiB, ekspansi 2 GiB, JSON 32 MiB, 10.000 file, media 10 MiB/file, cadangan minimum ruang disk 512 MiB. ZIP disimpan/diperiksa secara streaming; path berbahaya, symlink, file tak dikenal, duplikat, enkripsi, ukuran berlebih, MIME/hash/reference yang tidak cocok ditolak. Artefak privat dan cadangan pengaman tersedia 24 jam dan dibersihkan saat request admin setelah kedaluwarsa. Unduhan hanya untuk admin pembuat pekerjaan.

Lihat [ADMIN](ADMIN.md) untuk alur penggunaan dan [TESTING](TESTING.md) untuk bukti serta batas pengujian terbaru.
