# Pengujian versi VPS dan batas verifikasi

## Branch Hostinger MySQL — 14 Desember 2026

MariaDB lokal 11.4.14, Node 24.20.0 dan Next 16.4.6. Instalasi frozen, typecheck, build produksi tanpa variabel database dan 26 tes lulus. Lint mencatat 0 error dan 21 warning pada kode lama. Integrasi mode Next biasa dan standalone meliputi sesi, CRUD, draf, konflik, media, impor SQL, backup dan restore ZIP. QA responsif publik di Chrome dan CMS di Chrome, Firefox serta WebKit lulus. SQL admin yang dibuat lewat CLI interaktif juga diimpor dan dipakai login.

Cadangan CMS dari 13 Desember diuji dalam database lokal sementara. Dump SQL hasil pemulihan berhasil diimpor ulang dan menampilkan metadata 13 karya, 6 prestasi, serta 96 media. Checksum setiap berkas media sesuai manifest cadangan. Rilis MySQL belum diuji pada hPanel dan Docker daemon tidak tersedia di Mac saat pengujian.

Hasil VPS di bagian berikut merekam rilis SQLite sebelumnya. Perintah di bagian akhir memakai MySQL/MariaDB.


## Deployment VPS HTTPS — 19 Oktober 2026

Deployment `https://teater-gabung.briliando.dev` telah diuji pada Ubuntu 24.04 LTS x86_64, Docker 29.8.2, Compose v5.6.0 dan Nginx 1.24.0. Domain langsung menunjuk VPS. Aplikasi satu instance memakai image `teater-gabung-vps:20261019-v1`, user 1001:1001, volume permanen `/data`, dan port **127.0.0.1:3101** karena 3100 dipakai layanan lain. Rincian instalasi serta bukti operasi ada pada [catatan deployment](DEPLOYMENT-TEATER-GABUNG.md).

| Pemeriksaan ulang | Hasil aktual |
|---|---|
| Frozen install, typecheck, lint | **Lulus**; lint 0 error/21 warning. |
| Unit/SQLite tests | **26 lulus**. |
| Build, integrasi standalone dan integrasi HTTP | **Lulus**, termasuk worker ZIP, native SQLite, CRUD/draf/version/CSRF/media/ekspor/impor/backup/restore. |
| Compose/build/run Linux | **Lulus** di VPS. `pnpm test:container` pada Mac meneruskan Docker melalui SSH dan mengakses QA loopback melalui tunnel; image dibangun di Linux dan kemudian dipakai aplikasi utama. Mutasi suite disesuaikan dengan token generasi CMS terkini. |
| Persistensi container | **Lulus** pada project terpisah: perubahan profil, unggahan PDF dan sesi tetap ada setelah stop/remove/recreate dengan volume sama. Volume QA dipertahankan. |
| Readiness dan non-root | **Lulus**: container healthy/restart 0, UID 1001, DB 600, uploads 700, listener hanya loopback 3101. Startup melakukan migrasi/seed sebelum request. |
| HTTPS dan renewal | **Lulus**: sertifikat Let's Encrypt domain tepat, HTTP → HTTPS, `certbot renew --cert-name ... --dry-run` berhasil. |
| Domain publik | **Lulus**: beranda, galeri, prestasi, enam jenis detail, health dan robots; noindex tetap aktif, admin/preview/API anonim ditolak. |
| Browser deployment | **Lulus** Chrome 1440×1000 dan 390×844: slider/menu, tanpa overflow, login admin aktual, cookie Secure/HttpOnly/SameSite=Strict, CSRF dan logout. Tidak ada exception JavaScript dalam smoke test ini. |
| Backup dan restore awal | **Lulus** memakai CLI/Linux ke volume terpisah; integrity check, delapan entri, akun admin dan nol sesi aktif. Salinan privat Mac cocok dengan checksum manifest. |
| Isolasi layanan lama | **Lulus** checksum konfigurasi Nginx awal; lima container lain mempertahankan ID/waktu start/restart count. |

Smoke test domain tidak menggantikan seluruh QA CMS/ZIP multibrowser sebelumnya. Perubahan konten destruktif tidak dijalankan pada database utama VPS; tes mutasi memakai data sementara/volume QA terpisah. Tidak ada klaim migrasi data deployment lama. Bagian berikut adalah riwayat sebelum deployment ini.

## CMS mobile, dropdown dan backup website — 19 Oktober 2026

Implementasi serta QA terbaru mencakup navigasi CMS yang selalu terjangkau, dialog isian belum tersimpan, dropdown Radix, pencarian/pagination media, dan backup/restore ZIP. Halaman publik mempertahankan desain sebelumnya. Seluruh QA mutasi dan pemulihan memakai database/media sementara dengan sesi nyata. Database lokal hanya menerima migrasi tambahan; enam karya dan nol unggahan tetap sama. Sebelas file aset publik dibandingkan dengan arsip source dan identik.

| Pemeriksaan | Hasil |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm db:migrate` | **Lulus**; migrasi 0000/0001 tetap utuh, 0002 menambahkan transfer/generasi. |
| `pnpm typecheck`, `pnpm build` | **Lulus**, termasuk bundel worker, CLI dan standalone. |
| `pnpm lint` | **Lulus tanpa error**, 19 warning mengenai img/navigasi/variabel yang tidak digunakan. Output dist sekarang dikecualikan dari lint source. |
| `pnpm test` | **26 tes lulus**. |
| `pnpm test:cms-browser` | **Lulus**, Chrome 155, Firefox 157 dan WebKit 27.2 dalam satu pengujian berurutan, dilanjutkan integrasi HTTP. |
| `pnpm test:browser` | **Lulus**, regresi publik dan editor Chrome, termasuk seluruh integrasi HTTP. |
| `pnpm test:integration`, `pnpm test:standalone` | **Lulus**, termasuk pekerjaan ZIP, unduhan dan restore pada runtime biasa/standalone. |
| `pnpm test:dev` | **Lulus**, tiga halaman masing-masing 8 detik tanpa reload/HMR berulang. |
| Compose config | **Lulus** melalui executable Compose Docker Desktop. |
| `pnpm test:container` | **Terhalang**: Docker daemon tidak aktif; tidak ada klaim image/container lulus. |

QA CMS memeriksa 320, 390, 600, 601, 768, 820, 1024 dan 1440 CSS px serta reflow pada 720 CSS px. Ini pengujian viewport, bukan zoom native atau perangkat fisik. Header tetap dapat diklik setelah scroll panjang; tutup drawer mempertahankan scroll/fokus; perpindahan bagian menuju judul baru dan bertahan setelah reload URL. Ketiga pilihan penjagaan isian, validasi yang gagal, keyboard dropdown (Home/End/Arrow/Enter/Escape), pencarian/pagination 24 media, bar simpan dan job backup diuji. Chrome juga mengunduh ZIP lalu mengunggahnya ke UI, meninjau ringkasan dan membatalkan konfirmasi pemulihan. Penerapan restore sesungguhnya diuji melalui API di suite integrasi runtime biasa dan standalone, bukan pada data lokal.

QA menemukan dan memperbaiki perpindahan scroll dari fokus header sticky serta fokus yang terlambat setelah penutupan drawer. Header mobile memakai posisi fixed dengan ruang layout; callback tidak mengambil fokus dari kolom yang sudah sedang diisi. Simulasi VisualViewport menguji penyembunyian/pemunculan bar simpan; keyboard iOS/Android fisik masih perlu smoke test manual. Tangkapan terbaru ada pada `tests/results/cms/`, termasuk dropdown Chrome/WebKit yang memakai desain sama.

Tes arsip mencakup byte asli/draf/media belum digunakan, tidak adanya akun/sesi/DB dalam ZIP, unduhan >10 MiB, batas konten JSON 32 MiB, path traversal/absolut, symlink, duplikat, checksum/MIME/referensi yang rusak, ekspansi berlebih, konflik key media, rollback transaksi, revisi saat review, generasi tab lama, penolakan 401/403/404/410/423, cadangan pengaman gagal, worker terputus dan pemulihan status setelah restart. Kebijakan ruang kosong diperiksa tanpa memenuhi disk host secara sengaja. Kondisi power loss filesystem/host tidak disimulasikan.

Safari asli 18.6 tersedia, tetapi Remote Automation dinonaktifkan pada pengaturan pengguna. WebKit adalah pemeriksaan engine tersendiri dan **bukan** bukti Safari asli sudah diuji. Nginx/HTTPS, Safari perangkat nyata, dan container masih memerlukan verifikasi di lingkungan target. Contoh konfigurasi unggahan ZIP diperbarui, tanpa memasang/reload Nginx atau deploy.

Untuk menjalankan suite baru:

```sh
pnpm exec playwright install firefox webkit
pnpm build
pnpm test:cms-browser
```

Chrome memakai executable aplikasi lokal (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`); sesuaikan executable suite jika dijalankan pada OS lain. Versi engine di atas adalah yang tersedia saat QA. `pnpm test` membangun worker sebelum menjalankan unit test; `pnpm dev` juga membangunnya saat startup.

## Ukuran kontrol dan motion — 19 Oktober 2026

Plan ukuran menu/tombol dan transisi telah diterapkan. Hero langsung tersedia dengan gerak teks singkat; menu dan lightbox memiliki animasi masuk. Seluruh gerak dekoratif, termasuk backdrop dialog, mengikuti reduced motion. Area tekan memakai ukuran elemen sebenarnya; pseudo-element yang menutupi logo tablet dihapus. QA juga memperbaiki penempatan kolom judul/aksi CMS ponsel dan tanda titik judul hero yang terpisah pada layar 320 px.

| Pemeriksaan | Hasil |
|---|---|
| Instalasi frozen | **Lulus**, dependency tidak berubah. |
| `pnpm typecheck`, `pnpm build` | **Lulus**, termasuk standalone dan CLI. |
| `pnpm lint` | **Lulus tanpa error**, 25 warning yang sudah ada. Skrip browser setelah perubahan juga diperiksa ESLint tanpa error/warning. |
| `pnpm test` | **21 tes lulus**. Regresi interaksi ditambahkan pada suite browser. |
| `pnpm test:browser` | **Lulus**, mencakup QA Chrome dan seluruh integrasi HTTP dengan database/media sementara serta sesi admin nyata. |
| `pnpm test:standalone` | **Lulus**, integrasi HTTP dan optimizer gambar pada paket standalone. |
| `pnpm test:dev` | **Lulus**, beranda, galeri kategori Sastra dan login masing-masing 8 detik tanpa reload/restart HMR; isian login tetap utuh. |
| Compose config | **Lulus** melalui executable Compose bawaan Docker Desktop. CLI Docker pada PATH belum menemukan plugin tanpa konfigurasi tambahan. |
| `pnpm test:container` | **Terhalang**, Docker daemon tidak tersedia pada `/var/run/docker.sock`. Plugin diarahkan dengan konfigurasi sementara; tidak ada container/volume staging yang dibuat atau diubah. |

Cakupan QA browser tambahan:

- Beranda dan editor CMS: 320, 390, 600, 601, 768, 820, 1024, 1025 dan 1440 CSS px. Reflow 200% tetap diuji pada 720 CSS px/DPR 2; ini bukan zoom native OS/browser.
- Titik tengah dan tepi area klik header, hero, filter dan menu; klik di luar hamburger tidak mengaktifkan menu. Klik logo tablet benar-benar membuka beranda.
- Tab melewati menu tertutup; Enter/Space membuka menu; Escape menutup dan mengembalikan fokus. Simulasi CDP Enter menyertakan karakter untuk menjalankan aktivasi tombol native.
- Reduced motion: hero, menu dan lightbox/backdrop tidak memiliki animasi aktif; slider tetap berfungsi. Hero dan CTA tetap tersedia saat gambar gagal dimuat dan saat JavaScript dinonaktifkan.
- Margin hero tetap 28 px pada ponsel, tombol bertumpuk pada layar sempit, dan tanda baca judul tidak menjadi baris terpisah.
- Daftar CMS pada 320, 390, 820, 1024 dan 1440 px: judul/thumbnail dan tombol edit/hapus tersusun dengan benar, area klik tidak tertutup, tanpa overflow halaman.
- Smoke test build produksi terakhir: hover CTA sekunder tetap transparan; emulasi touch 390 px (`pointer:coarse`, tanpa hover) dapat mengetuk filter Sastra dan menggeser slider secara native.
- Alur kategori/history/kembali, enam jenis detail, lightbox/fokus, unggahan, validasi, konflik 409, clipboard ditolak dan login ulang tetap lulus tanpa exception JavaScript.

Seluruh 17 berkas aset/vendor/lisensi dibandingkan checksum dengan snapshot sebelum pekerjaan dan identik. Login serta mutasi QA hanya memakai database sementara; akun dan konten lokal pengguna tidak dibuat atau diubah.

### Perbandingan performa lokal

Pengukuran Chrome headless pada build produksi: cache browser dinonaktifkan, CPU slowdown 4×, latency 40 ms, unduh 625.000 byte/detik, unggah 125.000 byte/detik; median tiga navigasi untuk setiap viewport/mode. Data berasal dari PerformanceObserver, bukan Lighthouse atau Core Web Vitals lapangan.

| Metrik | Sebelum | Sesudah | Sesudah, reduced motion |
|---|---:|---:|---:|
| LCP 390 px | 548 ms | 576 ms | 556 ms |
| CLS 390 px | 0 | 0 | 0 |
| LCP 1440 px | 556 ms | 580 ms | 560 ms |
| CLS 1440 px | 0,001193 | 0,001411 | 0,001416 |

Median LCP normal berbeda 24–28 ms pada sampel ini; hasil ini tidak menyimpulkan perubahan kecepatan di lapangan. Pergeseran layout desktop kecil juga terdapat sebelum perubahan dan saat animasi dinonaktifkan. Jumlah resource tetap 17 setelah navigasi pertama (18 pada navigasi pertama termasuk favicon). Foto/teks hero tetap terlihat sejak awal; tidak ada dependency animasi atau media baru.

Screenshot, ukuran kontrol, JSON performa dan runner pengukuran tersimpan lokal pada `tests/results/ux/`, yang diabaikan Git/Docker. Nginx/HTTPS, perangkat fisik, konten resmi dan persistensi container tidak diuji pada pekerjaan ini.

## Perbaikan reload development — 19 Oktober 2026

Server `next dev` dengan Turbopack default Next 16.4.2 mengalami loop restart HMR pada lingkungan lokal ini. Chrome mencatat 89 navigasi dokumen dalam pengamatan sekitar 8 detik, disertai pesan WebSocket `turbopack-message` dengan `type: restart`. Pemeriksaan HTTP 200 dan suite produksi sebelumnya tidak memeriksa perilaku hot reload development ini.

`pnpm dev` sekarang memilih `--webpack` secara eksplisit. Pengujian `pnpm test:dev` pada server lokal yang berjalan **lulus**: masing-masing beranda, galeri kategori Sastra, dan halaman login diamati selama 8 detik setelah pemuatan awal, tanpa navigasi dokumen tambahan atau pesan restart HMR. Kategori dan isian login tetap utuh, socket HMR terhubung, dan tidak ada exception JavaScript. Typecheck dan lint untuk skrip regresi juga lulus.

Tes ini menggunakan profil Chrome sementara, tidak login, tidak mengirim formulir, dan tidak mengubah konten atau akun lokal. Jalankan `pnpm dev`, lalu `pnpm test:dev` dari terminal lain tanpa mengedit source selama pengamatan. `TEST_BASE_URL` dan `CHROME_BIN` dapat menentukan origin HTTP loopback dan executable Chrome. Pengujian ini tidak menyimpulkan bahwa seluruh masalah Turbopack pada platform lain memiliki penyebab internal yang sama.

## Penyempurnaan UI/UX — 19 Oktober 2026

Perubahan dan alasan desain tersedia pada [audit UI/UX](UI-UX-AUDIT.md). Verifikasi menggunakan Node 24.20.0, pnpm 11.25.0, database/media sementara, dan autentikasi server yang sebenarnya. Akun admin lokal pengguna tidak dibuat atau diubah.

| Pemeriksaan | Hasil |
|---|---|
| `pnpm install --frozen-lockfile` | **Lulus**, dependency tetap sesuai lockfile. |
| `pnpm typecheck` dan `pnpm build` | **Lulus**, termasuk standalone, bundling CLI dan penyiapan runtime. |
| `pnpm lint` | **Lulus tanpa error**, 25 warning untuk gambar langsung, navigasi reload, variabel lama dan CLI hasil build. |
| `pnpm test` | **21 tes lulus**, termasuk normalisasi kategori dan pemetaan kesalahan validasi Indonesia. |
| `pnpm test:browser` | **Lulus**, menjalankan integrasi HTTP dan Chrome pada database sementara. |
| `pnpm test:standalone` | **Lulus**, menjalankan integrasi HTTP dengan `.next/standalone/server.js`, termasuk native image optimizer. |
| Konfigurasi Compose | **Lulus** melalui executable Compose bawaan Docker Desktop. CLI `docker compose` pada PATH belum menemukan plugin tanpa konfigurasi tambahan. |
| `pnpm test:container` | **Terhalang**: setelah plugin diarahkan melalui konfigurasi sementara, build tidak dapat terhubung ke Docker daemon; socket Docker Desktop tidak tersedia. Tidak ada container atau volume staging yang diubah. |

Cakupan browser:

- Beranda pada 320, 390, 820, 1024 dan 1440 px; font UI lokal, tanpa overflow halaman, tanpa tautan admin publik, dan tombol slider.
- Reflow 200% disimulasikan dengan viewport 720×500 CSS px dan DPR 2 untuk layar fisik 1440×1000; beranda, galeri dan prestasi tidak overflow. Ini bukan pengujian zoom native seluruh browser/OS.
- Filter kategori, refresh, Back/Forward, tautan detail, anchor kembali, dan fokus kartu yang terlihat di bawah header sticky.
- Escape dari tombol dan tautan menu ponsel; nama lightbox dalam accessibility tree, navigasi foto, Escape, dan pengembalian fokus.
- Enam jenis detail di ponsel, keadaan kosong slider versus arsip, reset filter, dan sampul gagal yang mempertahankan bingkai.
- CMS login nyata; validasi profil dan karya; indikator perubahan karya/prestasi; unggahan tertunda dengan simpan/navigasi terkunci; unggahan gagal; foto album yang belum dimasukkan; slug terpakai; konflik versi; clipboard ditolak dengan salinan manual; sesi dicabut, login ulang di tab baru, dan penyimpanan isian yang tetap utuh.
- CMS pada 320, 390, 820, 1024 dan 1440 px tanpa overflow. Tidak ada exception JavaScript selama suite berhasil.

Sampul `cover-poem.png` berukuran **1.872.544 byte**; respons optimizer WebP lebar 640 px pada kualitas default 75 berukuran **22.070 byte**, sekitar **98,8% lebih kecil**. Ini perbandingan ukuran satu gambar, bukan pengukuran LCP atau Core Web Vitals lapangan. Sumber gambar asli dan seluruh aset publik dibandingkan dengan snapshot sebelum perubahan dan tetap utuh.

Screenshot tersimpan lokal di `tests/results/ux/` (diabaikan Git/Docker). Materi resmi, media deployment lama, Nginx/HTTPS, pemutaran media eksternal aktual dan persistensi container belum diverifikasi pada sesi ini.

Perintah tambahan setelah build:

```sh
pnpm test:browser
pnpm test:standalone
```

`test:browser` memerlukan Chrome; atur `CHROME_BIN` bila lokasinya tidak terdeteksi. Suite membuat profil browser sementara dan menjalankan login lewat formulir. Kredensial QA acak hanya berada di memori, bukan argumen proses atau log. `test:standalone` menyalin aset publik/static ke direktori build standalone untuk memeriksa packaging lokal; tidak menulis database/media pengguna. Tes container mencakup respons optimizer ketika Docker tersedia.

## Verifikasi lokal — 19 Oktober 2026

Aplikasi berhasil dijalankan pada macOS arm64 dengan Node **24.20.0**, pnpm **11.25.0**, Next **16.4.2**, React **19.3.1**, dan better-sqlite3 **13.0.3**. Server development mendengarkan `127.0.0.1:3000`; origin kanonis lokal adalah `http://localhost:3000` dengan HTTP loopback eksplisit. Database lokal memakai `data/teater.sqlite`. Akun admin lokal belum dibuat; gunakan `pnpm admin:create` melalui terminal interaktif.

Instalasi pertama menemukan 36 entri lockfile tanpa integrity. Lockfile dibangun ulang menggunakan resolver pnpm dan registry, tanpa melonggarkan kebijakan verifikasi. Instalasi berikutnya dengan `pnpm install --frozen-lockfile` **lulus**.

| Pemeriksaan lokal | Hasil |
|---|---|
| Migrasi dan seed better-sqlite3 | **Lulus**, database baru berisi konten bawaan dan penanda seed persisten. |
| `pnpm typecheck` | **Lulus**. |
| `pnpm lint` | **Lulus tanpa error**, 18 warning pada gambar, variabel lama dan navigasi reload. |
| `pnpm test` | **19 tes lulus**, termasuk SQLite, sesi nyata, seed sekali, media, importer dan backup/restore. |
| `pnpm build` | **Lulus**, termasuk output standalone, bundling CLI dan penyiapan runtime. |
| `pnpm test:integration` | **Lulus** pada build produksi dengan database/media sementara: SSR, login/logout, CMS, draf/preview, CSRF, konflik versi, media, ekspor/impor, seed dan backup/restore. |
| HTTP server development | **Lulus**: health 200, beranda/galeri/prestasi dan enam detail karya 200; `/admin` anonim redirect ke login; API admin anonim 401. |
| Chrome desktop/mobile | **Lulus smoke test** pada 1440×1000 dan 390×844: font UI lokal, gambar hero, tanpa overflow halaman/tautan admin publik, panah slider dan scroll-snap, menu ponsel, grid arsip dan form login. Tidak ada exception JavaScript atau respons aset HTTP gagal dalam pemeriksaan tersebut. Screenshot tersedia lokal di `tests/results/` (diabaikan Git). |

Pemeriksaan browser ini mencakup beranda, galeri dan login, bukan seluruh interaksi CMS/detail melalui browser. Pengujian login dan operasi CMS lengkap dijalankan melalui suite integrasi HTTP. Build/run container, persistensi volume Docker dan Nginx/HTTPS Ubuntu **tidak diuji ulang pada sesi lokal ini**. Data deployment lama tetap belum dimigrasikan. Tabel berikut merupakan catatan historis sebelum akses instalasi lokal tersedia.

## Hasil aktual pada lingkungan penyiapan source

Dicatat 19 Oktober 2026. Source lama tetap terpisah; tidak ada deployment ke VPS/Sites/Cloudflare atau pemasangan/reload Nginx host.

| Pemeriksaan | Hasil aktual |
|---|---|
| Instalasi pnpm frozen lockfile | Dicoba, **terhalang akses registry/DNS**. pnpm mengenali lockfile up-to-date dan melewati resolution, lalu verifikasi metadata gagal fetch registry.npmjs.org. Instalasi penuh belum lulus. |
| Lockfile | Specifier package.json dan seluruh 661 snapshot graph diperiksa konsisten; dependency platform lama yang tidak terpakai dipangkas. Dependency baru/pembaruan belum seluruhnya diunduh dan diverifikasi oleh instalasi frozen. |
| Lint | **Lulus tanpa error**, warning gambar/variabel lama dan navigasi reload. Dijalankan dengan ESLint dari cache lokal, bukan instalasi frozen lengkap. |
| Tes tanpa native SQLite | **13 lulus**: validasi konten/URL/streaming, origin, body/upload bounds, presentasi, hash scrypt/salt/password salah, cookie/proxy, origin konfigurasi, batas hashing paralel dan fixture format ekspor/referensi media. |
| Bundling CLI | **Lulus** esbuild; ini verifikasi bundling, bukan eksekusi CLI dengan native SQLite. |
| Migrasi SQL | **Lulus pemeriksaan sintaks SQLite** pada DB sementara menggunakan Python sqlite3; tujuh tabel konten/auth dibuat. Protokol backup API → snapshot DELETE → baca read-only juga diperiksa memakai Python sqlite3. Ini bukan pengujian migrator/backup better-sqlite3. |
| Preservasi desain | CSS, seluruh 11 aset publik, 4 file lisensi, lib/defaults.ts, docs/DESIGN.md dan migrasi 0000 dibandingkan byte dan **identik** dengan source awal. Komponen publik dipertahankan; dua tautan header menggunakan Next Link dengan keluaran anchor yang sama. |
| Typecheck penuh | Dicoba, **belum lulus** karena better-sqlite3/types dan sejumlah dependency UI tidak tersedia dalam cache. Koreksi error kode yang ditemukan sudah dilakukan; typecheck instalasi lengkap tetap wajib. |
| Build produksi | Dicoba dengan Next yang tersedia dalam cache (16.3.8), **gagal resolve better-sqlite3**. Target package/lockfile adalah Next 16.4.2 dan React 19.3.1; build pada versi target belum terverifikasi. |
| Seluruh unit/SQLite/session tests | Dicoba, suite DB/sesi tidak dapat dimuat karena better-sqlite3 belum terinstal. Kelulusan 13 tes di atas tidak berarti seluruh suite lulus. |
| Integrasi HTTP/SSR/CMS | Dicoba, **terhalang module better-sqlite3/build**. Pengujian tersedia tetapi belum lulus. |
| Compose config | **Lulus** `docker compose config --quiet` dengan origin HTTP loopback eksplisit. Ini validasi konfigurasi, bukan startup container. |
| Build/run container dan persistensi | Dicoba lewat tests/container.mjs. **Terhalang permission Docker/buildx**, dan akses Docker daemon juga ditolak sandbox. Image, migrasi startup dan persistensi setelah recreate belum terverifikasi langsung. |
| Browser desktop/mobile | Chrome terpasang, tetapi aplikasi belum dapat dijalankan akibat dependency/build di atas. **Belum dilakukan** pemeriksaan visual/interaksi desktop/mobile. |
| Nginx/HTTPS Ubuntu | Contoh konfigurasi dan prosedur tersedia; **belum dipasang atau diuji pada VPS**. |
| Migrasi data aktual | Ekspor CMS/media lama belum tersedia; **belum dilakukan**. Fixture pengujian sintetis, bukan data aktual. |

Sebagian alat/dependency dipulihkan dari cache npm lokal untuk pemeriksaan yang memungkinkan. Ini bukan pengganti instalasi sesuai lockfile. Jalankan seluruh pemeriksaan di bawah pada lingkungan dengan akses instalasi dan Docker sebelum menerima staging sebagai terverifikasi.

## Perintah lengkap untuk MySQL/MariaDB

Node 24 LTS dan pnpm 11.25.0. Jalankan pengujian DB pada server MariaDB/MySQL sementara. User QA memerlukan izin membuat dan menghapus skema dengan prefiks `teater_test_`. Tes mengatur DB_NAME sendiri dan membersihkan skema ketika selesai.

```sh
export TEST_MYSQL_HOST=127.0.0.1 TEST_MYSQL_PORT=33316 TEST_MYSQL_USER=root
# Isi TEST_MYSQL_PASSWORD jika server QA membutuhkannya.
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:integration
```

Build tidak memerlukan DB staging, akun/secret autentikasi atau akses layanan runtime. Driver mysql2 dan font diinstal dari dependency. Tes runtime memerlukan **build terkini**, database/unggahan sementara dan akun test acak; tidak menggunakan header identitas untuk memberi akses.

```sh
# Setelah .env diisi; hanya validasi konfigurasi.
docker compose config --quiet
pnpm test:container
```

Container test menggunakan project/image QA acak, volume terpisah dan port 3199; `TEST_HOST_PORT` dapat diganti jika sedang terpakai. Tidak menghapus volume QA atau staging. Pengujian ini perlu akses Docker daemon, download base image/dependency dan buildx.

## Cakupan yang diimplementasikan

- `content.test.ts`, `presentation.test.ts`: konten/URL, stream providers, default yang diberi label, origin, batas body dan byte MIME, filter/ringkasan/sampul.
- `password.test.ts`: scrypt dengan salt acak, password salah, penolakan hash invalid/password singkat, cookie, proxy, origin config dan batas hashing paralel.
- `import-format.test.ts`: fixture dengan bentuk persis ekspor CMS lama, field metadata, byte/MIME/ukuran, referensi, traversal dan penolakan status/metadata invalid.
- `database.test.ts`: migrasi, seed sekali, penghapusan tanpa seed ulang, draf tersembunyi, versi/slug, upload/delete/reference, kompensasi DB/filesystem, impor dry-run/konflik/rollback/metadata, impor dump SQL, akun admin dari SQL terpisah, checksum backup dan pemulihan SQL/media.
- `sessions.test.ts`: akun/hash, login sungguhan, token hashed di DB, rotasi, kedaluwarsa, logout, pencabutan saat reset dan rate limit MySQL.
- `runtime.mjs`: server Next hasil build; publik dan enam jenis detail, admin anonim/header platform palsu ditolak, login/logout cookie, CRUD/preview/draf/terbit, CSRF, versi 409, upload/read/ETag/PDF/delete, format/ukuran, media masih dipakai, ekspor/impor, seed berulang, backup/restore.
- `container.mjs`: build image/startup/readiness, login nyata, edit profil dan upload, stop/remove/recreate container dengan volume sama, pemeriksaan konten/media/sesi persisten.

## QA browser setelah aplikasi berjalan

1. Desktop 1440 px dan mobile 390 px: urutan hero → profil/sejarah → Galeri & karya → prestasi → kontak; margin, warna, kontras dan gambar referensi/kredit.
2. Font UI Plus Jakarta Sans pada publik/CMS/header/footer; serif hanya judul/isi detail karya. Font dimuat lokal tanpa request Google Fonts.
3. Menu ponsel, filter, scroll-snap/swipe/keyboard dan tombol slider manual; tidak ada autoplay atau tautan admin publik. Arsip galeri tetap grid.
4. Cerpen/drop cap, puisi/baris, lakon/BABAK, lukisan/viewer, album/lightbox/Escape, musik keadaan kosong dan URL YouTube/Spotify valid, lampiran PDF.
5. `/admin` anonim meminta login; API anonim 401; draf tidak ditemukan publik. Login, simpan/preview/terbitkan, versi usang 409, perpustakaan media, file terpakai ditolak hapus, ekspor, logout dan penolakan sesi lama.
6. HTTPS: cookie __Host-/Secure/HttpOnly/SameSite=Strict, origin tepat, IP berasal dari Nginx yang menimpa input; noindex/robots dan respons privat no-store. Jangan hanya memeriksa tampilan untuk menyimpulkan keamanan.
7. Recreate container dan uji restore pada volume terpisah; cocokkan profil, ID/slug/version, file dan login. Sesi backup sengaja dicabut pada restore.

## Rujukan versi dan keamanan

Next 16.4.2 dipilih setelah [pembaruan keamanan Next Oktober 2026](https://nextjs.org/blog/nextjs-security-update-october-14-2026); output memakai [standalone resmi](https://nextjs.org/docs/app/api-reference/config/next-config-js/output). Node 24 merupakan lini [LTS](https://nodejs.org/en/about/previous-releases). Password memakai scrypt N=2^15, r=8, p=3 sesuai salah satu konfigurasi [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Pembaruan ini tetap perlu diuji di lingkungan target; rujukan bukan hasil pengujian aplikasi.
