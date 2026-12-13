# Mengelola konten

## Akses

Buka `/admin` secara langsung. Halaman publik tidak memiliki tautan admin. Masuk dengan email/username dan password yang dibuat operator melalui CLI interaktif. Tidak ada akun bawaan, login platform, OTP atau layanan email. Gunakan **Keluar** untuk mencabut sesi. Sesi berlaku 8 jam; jika kedaluwarsa, masuk kembali sebelum menyimpan. Reset password dilakukan operator dengan `pnpm admin:reset` atau CLI container dan mencabut seluruh sesi admin tersebut.

## Navigasi di ponsel

Header **Menu admin** tetap terlihat saat scroll. Buka menu untuk berpindah bagian; menutup menu tanpa memilih mempertahankan posisi kerja. Jika ada perubahan, pilih **Simpan & lanjutkan**, **Buang perubahan**, atau **Tetap di sini**. Tombol simpan tetap di bawah layar dan kembali muncul setelah keyboard ditutup. Bagian terakhir tersimpan di URL, misalnya `/admin?bagian=works`.

Jenis karya/status memakai dropdown yang dapat dioperasikan dengan keyboard. **Pilih dari pustaka** membuka daftar gambar/PDF dengan pencarian nama dan halaman, bukan dropdown panjang. Pemilihan gambar tetap memerlukan Simpan formulir.

## Beranda

Ubah nama UKM, tagline, label, judul, pengantar, foto, teks alternatif, dan kredit foto. Tekan **Simpan perubahan**. Refresh halaman publik atau buka **Lihat website** untuk melihat konten terbaru.

## Tentang Kami

Profil dan sejarah menggunakan satu kolom isi. Pisahkan paragraf dengan baris kosong. Tidak ada kolom visi-misi maupun pengurus per periode. Blok “2000 / Awal perjalanan...” tidak digunakan.

## Karya

1. Pilih **Galeri & Karya → Tambah karya**.
2. Pilih jenis: pementasan, puisi, cerpen, lakon, lukisan, atau musik.
3. Isi judul dan slug unik. Slug adalah bagian URL, misalnya `/karya/malam-pertama`.
4. Isi penulis/seniman, tanggal, ringkasan, sampul, dan teks.
5. Untuk pementasan/lukisan, pilih atau unggah foto lalu tekan **Tambahkan foto** untuk memasukkannya ke album. Urutan album mengikuti penambahan.
6. Karya tulis dapat memiliki lampiran PDF. Teks utama dapat dibaca langsung tanpa mengunduh.
7. Untuk musik, tempel URL video YouTube atau track/album/playlist/episode/show Spotify. Pemutar muncul di halaman detail dan dimuat setelah ditekan. Ketersediaan pemutaran bergantung pada pengaturan penyedia/karya.
8. Simpan sebagai **Draf** jika belum siap. Gunakan **Pratinjau tersimpan** untuk memeriksa hasil.
9. Pilih **Terbit** kemudian simpan untuk menampilkannya. Jika ingin menyembunyikan kembali, ubah menjadi Draf.

“Karya pilihan” menentukan karya di slider beranda. Bila belum ada karya pilihan, slider menampilkan semua karya terbit. Angka urutan yang lebih kecil tampil dahulu.

Isi ringkasan yang cukup panjang (sekitar 2–4 kalimat) dan nama pengarang untuk kartu editorial. Ringkasan tidak dipotong secara paksa. Pada data contoh, kartu memakai paragraf pembuka yang sudah ada; karya resmi memakai ringkasan CMS.

Status **Contoh konten** memberi penanda pada karya. Saat mengganti contoh dengan karya resmi, hapus tanda tersebut.

## Prestasi

Isi judul penghargaan, penyelenggara, tahun, kategori/tingkat, deskripsi, dan dokumentasi. Gunakan data resmi. Contoh bawaan tidak mengklaim UKM memenangkan penghargaan tertentu.

## Media

- Format: JPG, PNG, WebP, PDF. Batas: 10 MB per file.
- File SVG/HTML tidak diterima sebagai unggahan.
- Pilih file yang sudah diunggah lewat **Pilih dari pustaka** agar tidak perlu mengunggah ulang.
- Hapus file dari **Pustaka Media**. File yang masih dirujuk profil atau karya akan ditolak penghapusannya; lepaskan referensinya terlebih dahulu.
- Menghapus karya tidak otomatis menghapus foto/PDF.
- Foto dalam draf tidak tampil di daftar publik, tetapi URL media adalah URL baca publik jika diketahui. Jangan mengunggah dokumen rahasia.

## Kontak

Isi nomor WhatsApp aktif, email, alamat, tautan peta, serta akun Instagram, YouTube, Spotify, TikTok. Kolom tautan kosong tidak berubah menjadi tombol palsu. WhatsApp dapat menggunakan format `08…` atau `628…`.

## Penyimpanan, konflik, dan cadangan

Editor karya/prestasi menampilkan **Perubahan belum disimpan**. Tombol simpan dan perpindahan bagian menunggu unggahan selesai; kesalahan unggahan tampil di dekat kontrol. Foto yang baru dipilih untuk album harus dimasukkan memakai **Tambahkan foto** sebelum menyimpan.

Validasi menandai field yang perlu diperbaiki dan memindahkan fokus ke kesalahan pertama. Slug yang sudah dipakai dapat langsung diganti. Saat konflik versi, gunakan **Salin isian** sebelum memuat ulang. Bila clipboard tidak tersedia, salin manual dari kotak **Salinan isian**.

Saat sesi berakhir, isian tetap tersedia selama tab editor terbuka. Gunakan **Masuk di tab baru**, login sungguhan, lalu kembali ke editor dan simpan lagi. Login ulang tidak menyelesaikan konflik versi bila konten telah berubah di sesi lain. Isian belum tersimpan tidak disimpan otomatis ke browser atau server.

Perubahan tersimpan setelah tombol Simpan berhasil. Jika konten yang sama telah diubah di tab/sesi lain, CMS menolak versi lama agar tidak menimpa pekerjaan. Salin perubahan yang belum tersimpan, muat ulang, lalu terapkan kembali.

Buka **Cadangkan & pulihkan** → **Buat cadangan ZIP**, tunggu proses selesai, lalu **Unduh ZIP**. Cadangan berisi data yang sudah disimpan: semua konten terbit/draf, pengaturan website, media asli termasuk yang belum digunakan, PDF dan gambar bawaan. Simpan salinan unduhan di tempat lain. Tautan gambar eksternal/YouTube/Spotify tetap tautan. Akun admin, sesi, password, source dan konfigurasi hosting tidak termasuk ZIP.

Untuk restore: **Pilih ZIP website** → tunggu validasi → periksa tanggal dan jumlah konten sebelum/sesudah → **Lanjutkan pemulihan** → ketik **PULIHKAN**. Sistem membuat cadangan pengaman kondisi saat ini terlebih dahulu. Jika gagal membuat cadangan pengaman, konten tidak diganti. Restore mengganti seluruh konten/pengaturan/pustaka aktif; akun admin tetap. Jika isi website berubah sejak peninjauan, pilih **Tinjau ulang**. Setelah berhasil, tekan **Muat ulang CMS**. Tab editor lain juga wajib dimuat ulang; salin isian lokal bila perlu.

Aktivitas menampilkan status proses, unduhan ZIP dan cadangan pengaman. Berkas privat tersedia 24 jam dan hanya dapat diunduh admin pembuatnya. Maksimum ZIP 1 GB, ekspansi 2 GB, 10.000 file; unggahan media tetap 10 MB/file. Jika sesi berakhir, masuk kembali untuk memeriksa aktivitas. Setelah aplikasi terhenti, pekerjaan yang belum selesai ditandai gagal; konten yang sudah tersimpan tetap tersedia.

JSON metadata lama tetap dapat diekspor melalui API dan diimpor melalui CLI dengan direktori media asli; JSON tersebut tidak dapat digunakan sebagai ZIP restore lengkap. Backup fisik SQLite + media untuk operator, termasuk akun, tetap tersedia melalui [panduan VPS](DEPLOY-VPS.md).
