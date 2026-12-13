# Desain final yang dikunci — v2

Revisi akhir: font UI konsisten dan tautan admin publik dihilangkan. Halaman detail mempertahankan karakter editorial dari mockup yang disetujui.

Penyempurnaan interaksi 19 Oktober 2026 mempertahankan komposisi ini. Kategori arsip tersimpan dalam URL, detail memiliki navigasi kembali di awal/akhir, lightbox memiliki nama aksesibel, dan CMS menampilkan kesalahan per field serta pemulihan isian. Rincian keputusan dan pembanding ada pada [audit UI/UX](UI-UX-AUDIT.md).

Audit ukuran kontrol dan motion berikutnya telah disetujui: menu desktop 14 px, menu hamburger 16 px, tombol utama 14 px/48 px, filter dan tautan tindakan 13 px dengan tinggi minimum 44 px, serta tombol ikon minimum 44 × 44 px. Hamburger digunakan pada ≤1024 px. Pada ≤360 px tombol hero ditumpuk; margin halaman tetap. Hero langsung terlihat dengan gerak teks 8 px/480 ms, menu dan lightbox masuk 180 ms, serta feedback kontrol 150 ms. Semua gerak dekoratif mengikuti reduced motion. Ini penyempurnaan skala kontrol, bukan perubahan palet, font, proporsi konten atau urutan bagian.

## Susunan

1. Header tunggal dengan logo/nama, navigasi dan kontak; menu ringkas pada ponsel.
2. Hero foto berisi “Tempat cerita menemukan panggungnya.”, lapisan navy untuk kontras teks, dan kredit foto.
3. Mengenal Teater Gabung: profil dan sejarah dalam satu bagian, garis aksen cokelat, dan empat ikon bidang seni (pertunjukan, sastra, seni rupa, musik).
4. Galeri & karya: slider horizontal kartu editorial. Gambar di atas, kategori, judul, ringkasan panjang, nama pengarang, tautan detail. Desktop dua kartu utuh dan potongan berikutnya; ponsel satu kartu dan potongan berikutnya. Filter, swipe, keyboard/scroll dan tombol manual; tanpa autoplay.
5. Prestasi & pencapaian: dua kolom pada beranda dengan simbol piala/medali dan pembatas vertikal; daftar lengkap pada halaman arsip prestasi.
6. Kontak tiga kolom dengan ikon narahubung, lokasi, dan komunitas; garis aksen serta footer. Akses admin hanya melalui URL `/admin`.

Arsip `/galeri` menggunakan grid dengan filter. `/prestasi` memuat daftar lengkap. Tidak ada masthead “Literatur” tambahan atau beranda di dalam beranda.

## Proporsi dan ritme

- Palet: navy #142238, ivory #F6F1E7, brown #75533B, sand #D3B88F.
- Kontainer utama maksimum 1120 px: pada layar 1440 px terdapat margin 160 px per sisi.
- Ritme vertikal desktop 88 px per section; tablet 68 px; ponsel 56 px.
- Margin ponsel 28 px per sisi. Gutter desktop 32 px.
- Tentang memakai panduan 38,2% / 61,8%, dengan ruang antarkolom; ponsel menjadi satu kolom. Golden ratio menjadi panduan komposisi, bukan pemaksaan pada semua elemen.
- Gambar kartu 3:2. Detail cerpen memakai gambar lebar; puisi/lakon menggunakan crop panorama desktop dan 3:2 ponsel. Karya rupa tidak dipotong dalam viewer.
- Tombol utama, filter aktif dan navigasi slider berwarna cokelat. Tombol sekunder hero berbingkai ivory. Label contoh berwarna sand; garis pemisah tipis berwarna hangat.
- Simbol editorial berisi dari Font Awesome Free; ikon kontrol navigasi, unggahan, dan edit menggunakan Lucide. Semua ikon dekoratif disembunyikan dari pembaca layar dan tombol tetap memiliki label.

## Tipografi

Seluruh halaman umum, kartu, header/footer, tombol, formulir dan CMS memakai **Plus Jakarta Sans**. Hanya judul detail karya memakai **Cormorant Garamond**, serta isi karya memakai **Source Serif 4**. Ruang baca maksimum 660 px, isi 21 px desktop / 19 px ponsel dengan line-height 1,85.

Cerpen menggunakan drop cap pada paragraf pertama. Puisi menjaga pergantian baris dan bait; lakon membedakan label BABAK dan teks panggung. Badge contoh berada di bawah byline, dengan pemberitahuan lengkap pada akhir karya. Lukisan/pementasan memiliki pembesaran gambar bertombol bundar navy. Musik memakai pemutar YouTube/Spotify bila tautan valid tersedia; jika kosong, panel gelombang suara dan ikon putar dekoratif tidak menjadi tombol palsu.

## CMS

Sidebar navy dengan logo dan menu aktif cokelat. Daftar karya memiliki thumbnail, jenis karya, status, edit, dan hapus. Editor menampilkan pratinjau sampul, area unggahan berbingkai putus-putus, serta tombol simpan cokelat. Pada ponsel ≤820 px, header menu tetap dan drawer menggantikan menu panjang di awal halaman; bar simpan tetap di bawah. Dropdown jenis/status memakai Radix dengan CSS proyek; pustaka media berupa dialog pencarian. Rincian dan kontrak backup baru ada pada [audit CMS mobile](CMS-MOBILE-AUDIT.md).

## Konten

Pertahankan teks sumber. Jangan membuat nama pengarang, tanggal, penghargaan, kontak, atau akun sosial resmi. Contoh diberi label dan placeholder yang jelas. Unggah karya resmi melalui CMS. Tidak ada visi-misi, susunan pengurus atau blok statistik “2000”.
