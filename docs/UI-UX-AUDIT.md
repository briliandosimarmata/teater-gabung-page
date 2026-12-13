# Audit UI/UX dan penyempurnaan v2.0.1

Audit: 19 Oktober 2026. Sasaran utama adalah menjelajahi karya; cakupan meliputi halaman publik dan CMS. Penyempurnaan mempertahankan palet navy–ivory–brown, font lokal, lebar kontainer, margin halaman, proporsi kartu, urutan bagian, slider manual, grid arsip, dan karakter editorial detail karya. Pencarian publik tidak ditambahkan.

## Dasar penilaian

Audit awal menggunakan dokumentasi dan source, Chrome pada build produksi lokal, serta pemeriksaan situs pembanding. Beranda diperiksa pada 320, 390, 820, 1024, dan 1440 px; enam jenis detail, galeri, prestasi, dan login diperiksa pada ponsel. Penilaian awal CMS setelah login berasal dari source; verifikasi implementasi selanjutnya menggunakan database sementara dan sesi autentikasi nyata.

Ini audit heuristik dan pengujian interaksi, bukan penelitian pengguna atau pengukuran Core Web Vitals lapangan. Hasil verifikasi dan keterbatasan lingkungan dicatat pada [TESTING.md](TESTING.md).

## Pembanding

| Situs | Pengamatan desain | Penerapan yang relevan |
|---|---|---|
| [Esplanade — Offstage](https://www.esplanade.com/offstage) | Foto dominan, kategori lintas seni, dan format konten membantu pemilihan. | Pertahankan kategori; perjelas jumlah hasil, tindakan, dan keadaan kosong. |
| [Royal Shakespeare Company](https://www.rsc.org.uk/) | Foto produksi, judul, kreator, lokasi, dan tanggal memberi konteks. | Pertahankan hero dan tampilkan metadata resmi yang tersedia melalui CMS. |
| [Barbican — What’s on](https://www.barbican.org.uk/whats-on) | Kategori, judul, ringkasan, dan tindakan memudahkan pemindaian arsip. | Perbaiki kesinambungan penelusuran sambil mempertahankan grid dan kartu editorial. |

Pengamatan visual merupakan pertimbangan desain berdasarkan halaman yang diperiksa pada tanggal audit. Fitur transaksi, akun pengunjung, kalender, dan tata letak institusi tersebut tidak menjadi persyaratan proyek ini.

## Temuan dan perubahan

| Temuan awal | Perubahan implementasi |
|---|---|
| Filter Sastra kembali ke Semua setelah membuka detail dan kembali ke galeri. | Kategori tersimpan dalam URL dan dibawa pada tautan detail maupun kembali. |
| Tautan kembali hanya tersedia di akhir detail. | Navigasi kecil ditambahkan sebelum judul; navigasi akhir tetap ada. |
| Pengunjung kehilangan posisi karya dalam arsip. | Tautan kembali menyertakan anchor kartu; fokus dipulihkan ke kartu tersebut. |
| Pesan kosong slider dapat terbaca sebagai ketiadaan seluruh karya suatu kategori. | Pesan menyebut karya pilihan dan menawarkan arsip kategori yang sama. |
| Escape pada tombol menu tidak menutup menu ponsel. | Handler mencakup header dan memulihkan fokus ke tombol. |
| Lightbox belum bernama untuk pembaca layar. | Judul dialog terhubung secara semantik; nomor foto diumumkan singkat. |
| Kesalahan CMS tergabung dalam satu pesan. | Respons validasi menyertakan field; kontrol ditandai dan kesalahan pertama mendapat fokus. |
| Konflik slug dan versi sama-sama memakai HTTP 409 tanpa kode pembeda. | Kode kesalahan membedakan pemulihan slug dan versi. |
| Editor karya/prestasi belum menunjukkan status perubahan. | Indikator perubahan, perlindungan unggahan, dan salinan isian ditambahkan. |
| Menyimpan selama unggahan dapat mendahului media yang dipilih. | Penyimpanan dan navigasi internal menunggu unggahan; kegagalan tampil dekat kontrol. |
| Sampul PNG sekitar 1,8–2 MB dikirim langsung. | Sampul lokal memakai optimasi Next Image dan ukuran responsif; sumber asli dipertahankan. |

## Kontrak navigasi

- `/galeri?kategori=writing` menampilkan sastra; kategori lain mengikuti `WorkFilter`: `all`, `stage`, `art`, `music`.
- Nilai tidak dikenal, kosong, atau kategori berulang memakai Semua.
- `/karya/<slug>?kategori=writing` kembali ke `/galeri?kategori=writing#karya-<slug>`.
- URL lama tetap berfungsi. Filter Semua tidak memerlukan query.
- Pemilihan filter memakai History API yang terintegrasi dengan Next Router. Back/Forward dan refresh mempertahankan kategori.
- Jumlah hasil diumumkan lewat status singkat; seluruh grid tidak menjadi live region.

## Kontrak penyimpanan dan pemulihan CMS

Respons gagal tetap memiliki `error` dan status HTTP lama. Tambahan opsional:

```ts
code?: 'VALIDATION_ERROR' | 'VERSION_CONFLICT' | 'SLUG_CONFLICT';
fieldErrors?: Record<string, string[]>;
```

- Validasi: pesan Indonesia di field terkait, `aria-invalid`, deskripsi kesalahan, dan fokus ke kesalahan pertama.
- Slug terpakai: perbaiki slug pada isian yang tetap tersedia.
- Konflik versi: salin isian sebelum memuat ulang; versi server tidak ditimpa otomatis.
- HTTP 401: isian tetap di memori tab. Masuk melalui tab baru lalu simpan kembali. Sesi baru tetap mengikuti login server yang sebenarnya.
- Salinan memakai clipboard. Bila akses clipboard ditolak, tersedia textarea baca-saja yang dapat dipilih dan disalin manual. Tidak ada penyimpanan draf atau sesi ke localStorage.
- Field terkunci selama penyimpanan; tombol simpan dan perpindahan editor menunggu unggahan selesai.
- Foto album yang baru dipilih harus ditambahkan ke album sebelum penyimpanan, atau pilihannya dikosongkan.
- Pratinjau tetap menampilkan konten terakhir yang berhasil disimpan.

## Media dan aksesibilitas

Optimasi hanya berlaku pada jalur lokal `/images/` dan `/media/`; optimizer tidak diberi akses ke route admin atau domain eksternal. Sampul eksternal tetap memakai pemuatan browser langsung. Viewer album membuka sumber asli. Bila sampul gagal, bingkai tetap stabil dengan keterangan yang dapat dibaca.

Lightbox mempertahankan fokus, Escape, gambar utuh, dan navigasi panah sesuai [pola dialog WAI](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Audit lanjutan di bawah mengganti perluasan area sentuh semu dari implementasi awal dengan ukuran kontrol nyata.

## Audit lanjutan: ukuran kontrol dan motion

Audit lanjutan 19 Oktober 2026 dan plan disetujui pengguna: beranda langsung menampilkan hero dengan animasi singkat. Pengunjung dapat segera membuka karya; foto dan teks hero tidak disembunyikan oleh intro atau penantian gambar/JavaScript.

Pengukuran awal Chrome menemukan label menu desktop 11–12 px, menu ponsel 13 px, tombol hero ponsel 11 px, filter ponsel 10 px, dan tautan kembali 9 px. Tinggi tombol hero sudah 48 px sehingga pembesaran label lebih diperlukan daripada pembesaran keseluruhan tombol. Pseudo-element perluasan area klik hamburger tidak memiliki containing block pada tablet: pada viewport 820 px areanya menjadi 820 × 76 px dan menutupi logo. Implementasi kini menggunakan ukuran elemen sebenarnya dan menghapus pseudo-element tersebut pada semua kontrol.

Pembanding desktop 1440 px, berdasarkan halaman yang diperiksa saat audit:

| Situs | Sampel ukuran dan pengalaman | Keputusan |
|---|---|---|
| [Esplanade Offstage](https://www.esplanade.com/offstage) | Menu 16 px, CTA 18 px/56 px; akses editorial langsung dari hero. | Perjelas label dan sasaran tindakan tanpa menyalin skala seluruh situs. |
| [RSC](https://www.rsc.org.uk/) | Sebagian menu sekitar 12 px; hero fotografis dan CTA produksi yang menonjol. | Ukuran menu mengikuti kepadatan; CTA tetap mudah ditemukan. |
| [Nederlands Dans Theater](https://www.ndt.nl/en/) | Hero media besar dengan CTA 18 px/sekitar 49 px. | Suasana pertunjukan dibangun dalam beranda tanpa layar sambutan wajib klik. |

### Ukuran dan responsivitas

- Token CSS: label kontrol 13 px, label utama/menu desktop 14 px, menu terbuka 16 px, sasaran kontrol 44 px, tinggi tombol utama 48 px, ikon tombol 22 px.
- Navigasi desktop menjadi hamburger pada ≤1024 px; tinggi item menu terbuka minimum 48 px. Posisi identitas, tinggi header, dan margin halaman mengikuti breakpoint desain yang ada.
- Tombol hero memakai label 14 px dan tinggi minimum 48 px. Pada ≤360 px kedua tombol ditumpuk selebar kontainer; konten hero dapat menyusut sehingga margin 28 px tetap terjaga. Judul hero memakai penyesuaian 40–42 px pada layar sempit ini agar tanda titik tidak terpisah menjadi baris tersendiri pada 320 px.
- Filter 13 px/44 px dengan jarak 8 px dan pembungkusan baris. Tautan kartu, kembali, arsip, kontak, sosial dan media 13 px dengan tinggi minimum 44 px. Tautan arsip di bawah slider mendapat baris tersendiri pada ponsel.
- Panah slider 48 px desktop dan 44 px ponsel. Tombol ikon lain minimum 44 × 44 px; area target tidak meluas menimpa kontrol tetangga.
- CMS: menu/aksi sekunder 13 px, aksi utama 14 px, kolom edit/hapus 44 px, baris checkbox minimum 44 px. Penempatan kolom judul dan tombol pada daftar ponsel dibuat eksplisit agar auto-placement grid tidak menjepit judul di kolom ikon. Input dan select ponsel 16 px. Tindakan kartu media membungkus jika ruang sempit.

44 px merupakan sasaran kenyamanan produk, mengacu pada [Target Size Enhanced](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html); ini bukan klaim seluruh website memenuhi AAA. [WCAG 2.2 AA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) menetapkan minimum 24 × 24 CSS px dengan pengecualian. Label di bawah 14 px tidak otomatis merupakan pelanggaran WCAG.

### Gerak dan transisi

- Hero: teks naik 8 px selama 480 ms, hanya transform; opacity teks/foto tetap terlihat sejak awal.
- Kontrol: warna, border dan respons tekan 1 px selama 150 ms. Filter langsung mengganti hasil dan tidak memindahkan fokus.
- Menu dibuka dengan opacity/translateY(-6px) selama 180 ms; menu tertutup langsung memakai display:none sehingga tidak menerima klik atau Tab.
- Lightbox dibuka dengan opacity/skala 0,98 → 1 selama 180 ms; penutupan dan Escape tetap langsung memakai perilaku dialog native.
- Sampul mempertahankan zoom 1,025 selama 350 ms. Hover dekoratif hanya untuk perangkat yang mendukung hover dan pointer presisi.
- `prefers-reduced-motion: reduce` meniadakan animasi, transisi, transform dekoratif dan smooth scrolling, termasuk slider yang sudah menghormati preferensi tersebut.

Efek memakai CSS tanpa dependency atau state penyimpanan baru; pendekatan transform/opacity mengikuti [panduan performa animasi](https://web.dev/articles/animations-guide). Semua konten dirender server seperti sebelumnya. API, URL kategori, skema database, aset, font lokal, urutan bagian dan slider manual tetap berlaku. CMS mendapat penyesuaian ukuran/feedback kontrol, bukan animasi masuk dekoratif.

Regresi browser mencakup titik klik di tengah/tepi kontrol, klik di luar hamburger, logo tablet, Tab/Enter/Space/Escape, reduced motion, hero tanpa gambar/JavaScript, margin ponsel, serta tombol edit/hapus CMS. Hasil aktual dan batas pengujian dicatat pada [TESTING.md](TESTING.md).

## Materi resmi

Pengelola masih perlu menyediakan foto dokumentasi, karya, prestasi, dan kanal kontak resmi. Penanda contoh, kredit foto ilustrasi, dan keadaan kosong tetap dipertahankan. Implementasi ini tidak mengklaim materi atau media deployment lama sudah dipindahkan. Pembaruan konten terverifikasi dilakukan melalui CMS yang sudah tersedia.

Audit lanjutan CMS mobile, dropdown dan cadangan website: [temuan, pembanding dan implementasi](CMS-MOBILE-AUDIT.md). Hasil QA lintas browser serta batas Safari/container tersedia pada [Testing](TESTING.md).
