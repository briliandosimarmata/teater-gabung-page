# Development MySQL / MariaDB

Next.js standar pada Node 24 LTS; tidak memakai scaffolding ulang. UI publik, CSS, font lokal, ikon dan komponen desain v2.0.1 dipertahankan. Semua halaman yang membaca konten bersifat dynamic agar draft/status/perubahan CMS dibaca dari database saat request. Impor module server saat build tidak membuka DB atau memvalidasi secret/runtime origin.

## Lokal

Salin `.env.example` ke `.env`. Isi `SITE_URL=http://localhost:3000`, `ALLOW_HTTP_LOCAL=true`, `TRUST_PROXY=none`, `DATA_DIR=./data`. Isi DB_HOST, DB_PORT, DB_NAME, DB_USER dan DB_PASSWORD untuk server MySQL/MariaDB lokal. Gunakan database kosong khusus pengembangan. Node CLI memuat `.env` secara eksplisit; Next memuatnya sendiri. Node 24 dan pnpm 11.25.0:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm admin:create
pnpm dev
```

`pnpm dev` memakai Webpack secara eksplisit, sama seperti bundler build produksi. Pada lingkungan lokal ini, default Turbopack Next 16.4.2 mengirim restart HMR berulang meskipun source tidak diedit, sehingga browser terus memuat ulang. Setelah server siap, jalankan `pnpm test:dev` dari terminal lain untuk memeriksa kestabilan beranda, kategori galeri, dan isian login. Tes memakai profil Chrome sementara dan tidak mengirim formulir atau mengubah konten. Biarkan source tanpa perubahan selama pemeriksaan; `TEST_BASE_URL` dapat menentukan origin HTTP loopback lain.

Reset: `pnpm admin:reset`. Login serta password diminta di terminal. Minimal 12 karakter, maksimal 256. Tidak ada password default, password argumen shell, OTP, akun platform atau layanan email.

```sh
pnpm typecheck
pnpm lint
# Tentukan TEST_MYSQL_PORT dan TEST_MYSQL_USER pada server QA.
pnpm test
pnpm build
pnpm test:integration
```

Build menghasilkan `.next/standalone`, aset `.next/static`, serta CLI `dist/cli.mjs` dari esbuild. Next tracing menyertakan mysql2. `scripts/prepare-runtime.mjs` menyalin migrasi, aset, CLI dan worker ke output standalone. Gunakan DATA_DIR absolut untuk produksi lokal. Jalankan `pnpm start` setelah migrasi/seed untuk produksi lokal. Perintah Docker dan operasi ada pada DEPLOY-VPS.md.

## Peta source

| Lokasi | Tanggung jawab |
|---|---|
| `app/`, `components/`, `public/` | App Router, UI/aset final, CMS dan detail karya |
| `lib/config.ts` | Origin kanonis HTTPS/HTTP loopback, topologi proxy, data path; validasi lazy |
| `lib/database.ts` | Pool mysql2 lazy, prepared statements, transaksi InnoDB, migrasi/checksum |
| `db/index.ts`, `db/schema.ts` | Adapter Drizzle MySQL dan deklarasi skema |
| `lib/repository.ts`, `store.ts` | Seed sekali, data settings/entries/media, pembacaan publik hanya published |
| `lib/sessions.ts`, `auth.ts` | scrypt, sesi, rotasi/logout/reset, otorisasi server, rate limit persisten |
| `lib/media.ts` | Key acak, deteksi byte, filesystem, referensi dan konsistensi |
| `lib/security.ts`, `validation.ts` | Origin/CSRF, pembacaan body terbatas, Zod |
| `lib/importer.ts`, `backup.ts`, `scripts/cli.ts` | Impor JSON/media, dump SQL, backup SQL/media dan operasi CLI |
| `db/mysql/`, `drizzle/` | Migrasi MySQL aktif dengan checksum, riwayat SQLite utuh |
| `Dockerfile`, `compose.yaml`, `deploy/` | Image standalone, satu instance, volume, contoh Nginx |

`settings/main` menyimpan JSON profil, version, timestamp. `entries` mempertahankan ID, collection, slug, JSON, status, sort_order, version, updated_at. `media` mempertahankan key ID, nama, MIME byte, ukuran, created_at. `app_meta/seed_completed` mencegah pengisian ulang contoh setelah dihapus. Database baru diisi lewat CLI/startup, bukan melalui request publik. Migrasi yang telah diterapkan harus tetap utuh. Migrator MySQL mencatat checksum dalam vps_migrations. DDL MySQL melakukan commit sendiri, sehingga langkah migrasi harus dapat dicoba ulang. Tambahkan SQL bernomor baru dan sesuaikan schema bila mengubah tabel.

## Autentikasi dan proxy

Password: scrypt N=32768/r=8/p=3 (32 MiB, sesuai [rekomendasi OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt)), salt 16 byte acak, hasil 64 byte, perbandingan timing-safe. Sesi: token acak 32 byte di cookie, SHA-256 token disimpan di MySQL, masa berlaku 8 jam absolut. Login menghapus token sebelumnya; logout mencabut token; reset mencabut seluruh sesi admin. Tidak ada secret signing yang harus didistribusikan. Cookie HTTPS bernama `__Host-teater_session`, Path=/, HttpOnly, Secure, SameSite=Strict. Cookie HTTP lokal bernama terpisah.

Pekerjaan hashing dibatasi dua sekaligus agar RAM/antrean tidak tumbuh tanpa batas; permintaan tambahan menerima 429/Retry-After 2 detik. Rate limit: 10 upaya per 15 menit pada bucket IP dan akun, persisten MySQL; upaya dipesan dalam transaksi sebelum hashing. Nama akun yang tidak ditemukan tetap melakukan hashing dummy. Entri kedaluwarsa dibersihkan dan jumlah bucket dibatasi. Dalam mode `TRUST_PROXY=none` header IP diabaikan, satu bucket lokal dipakai. Dalam mode `nginx` hanya X-Real-IP valid yang dipakai; Nginx host wajib menimpanya dengan `$remote_addr`. X-Forwarded-For, ChatGPT, Access tidak dipercaya. Dengan topologi ini Nginx harus berada langsung di tepi jaringan; bila menambah proxy/CDN di depannya, konfigurasi dan validasi alamat perlu ditinjau kembali. Port aplikasi hanya loopback; pengguna lokal VPS dianggap operator tepercaya.

`SITE_URL` harus origin tepat tanpa slash akhir/path, tidak berasal dari Host atau forwarded header. HTTPS wajib kecuali HTTP loopback dengan opt-in eksplisit. Semua mutasi, termasuk login/logout, memerlukan Origin tepat. Tidak ada bypass autentikasi pada development. Keluaran admin/preview/login/API tidak di-cache. Draf tidak tampil di daftar/API/detail publik. Media adalah URL publik jika key diketahui, seperti kontrak lama; jangan unggah dokumen rahasia.

## API

Kesalahan CMS mempertahankan `error` dan status HTTP. Respons dapat menyertakan `code` (`VALIDATION_ERROR`, `VERSION_CONFLICT`, `SLUG_CONFLICT`) serta `fieldErrors: Record<string,string[]>`. Kode konflik versi tidak dipakai untuk konflik referensi media. Perilaku query kategori dan pemulihan editor didokumentasikan pada [audit UI/UX](UI-UX-AUDIT.md).

| Endpoint | Metode | Perilaku |
|---|---|---|
| `/api/auth/login` | POST | `{login,password}`, Origin wajib, sesi cookie HttpOnly |
| `/api/auth/logout` | POST | Origin wajib; cabut sesi |
| `/api/health` | GET | 200 `{ok:true}` siap, 503 `{ok:false}` tanpa detail DB |
| `/api/content` | GET | Settings dan konten published saja |
| `/api/admin/me` | GET | Identitas sesi admin |
| `/api/admin/settings` | GET/PUT | PUT `{data,version}` |
| `/api/admin/works`, `/achievements` | GET/POST | Termasuk draf; POST `{data}` |
| `/api/admin/works/[id]`, `/achievements/[id]` | PUT/DELETE | PUT `{data,version}`, DELETE `?version=N` |
| `/api/admin/media` | GET/POST | Multipart field file; batas 10 MiB + overhead body 128 KiB |
| `/api/admin/media/[id]` | DELETE | Tolak jika masih dipakai settings/karya/prestasi, termasuk draf |
| `/api/admin/export` | GET | Format ekspor CMS lama dipertahankan |
| `/media/[key]` | GET | MIME tersimpan, nosniff, ETag/304, cache publik 1 hari; PDF attachment |

Error: 400 validasi, 401 sesi, 403 origin, 404 endpoint/konten, 409 versi/slug/referensi, 413 batas ukuran, 415 format, 429 login limit, 500 kegagalan operasi. Query terikat parameter. Teks CMS hanya teks React, tanpa HTML mentah.

Unggahan menerima JPG/PNG/WebP/PDF berdasarkan magic bytes, tidak mengikuti ekstensi/MIME klien. Key UUID + ekstensi terdeteksi. Key filesystem divalidasi; file symlink tidak dilayani. File ditulis sementara, disinkronkan dan rename sebelum insert DB dalam writer lock, serta dibersihkan bila insert gagal. Jika koneksi terputus saat commit dan hasil transaksi belum diketahui, byte dipertahankan agar metadata yang mungkin sudah committed tetap memiliki file. Penghapusan meng-commit pelepasan metadata dahulu lalu menghapus byte; crash dapat meninggalkan file yatim, bukan referensi DB ke file yang telah dihapus. Kegagalan cleanup dicatat tanpa secret. Impor menggunakan pola kompensasi yang sama. Cadangkan lalu audit file yatim secara manual; jangan menghapus key terdaftar.

Keterbatasan staging: satu proses, tanpa pagination, tanpa email reset, media publik bila key diketahui, pemutar pihak ketiga hanya untuk URL yang divalidasi. Backup besar menahan writer lock sehingga mutasi dapat gagal sementara setelah batas waktu tunggu lock database; jadwalkan saat sepi atau hentikan aplikasi dan jalankan CLI backup dengan volume sama.

## CMS mobile dan transfer website

Lihat [audit CMS](CMS-MOBILE-AUDIT.md) untuk UX, format ZIP, batas dan konsistensi pemulihan. Skema MySQL membawa token generasi dan pekerjaan transfer privat dari versi sebelumnya. Semua mutasi konten mengirim header `X-CMS-Generation` dari props admin/GET `/api/admin/me`; token lama atau kosong ditolak 409 `CMS_RELOAD_REQUIRED`. `CMS_BUSY` memakai 423 selama fase pemeliharaan. Login/logout tidak memakai token generasi.

API baru: POST `/api/admin/backups`, GET `/api/admin/transfers`, GET `/api/admin/transfers/:id`, GET `/api/admin/transfers/:id/download`, POST `/api/admin/restores` (raw `application/zip`, streaming), POST `/api/admin/restores/:id/review`, POST `/api/admin/restores/:id/apply` (`expectedRevision`, `confirmation:"PULIHKAN"`). Semua endpoint memerlukan sesi nyata; mutasi memerlukan origin kanonis. Jobs bukan objek publik; status/unduhan dibatasi pemilik, 404 untuk pemilik lain dan 410 untuk berkas kedaluwarsa.

`pnpm worker:build` membundel ZIP/Zod dan logic worker ke `dist/site-transfer-worker.cjs` dengan mysql2 eksternal. Dev menjalankannya sebelum Next; setelah mengedit logic worker saat dev aktif, jalankan ulang `pnpm worker:build`. Build menyalinnya ke standalone; Docker membawa direktori tersebut dari standalone. Database/media aktual tidak digunakan oleh QA transfer. Format JSON ekspor dan CLI lama tetap didukung.

Transfer ZIP memakai `lib/site-archive.ts` (format/streaming/validasi/replace), `lib/site-transfers.ts` (pekerjaan/ownership/expiry), `lib/cms-state.ts` (revisi/generasi/maintenance), dan `lib/transfer-http.ts` (guard HTTP). Data awal CMS beserta token generasi dibaca dalam satu snapshot MySQL; pemeriksaan mutasi dilakukan di dalam transaksi writer untuk menutup race dengan restore. Worker menunggu ZIP dan direktori tersinkron ke disk sebelum menyatakan cadangan siap.
