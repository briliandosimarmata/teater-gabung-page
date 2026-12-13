# Teater Gabung — VPS staging, desain final v2.0.1

Website profil dan ruang karya UKM Teater Gabung, UNSIKA. Versi VPS ini merupakan salinan terpisah dari source lama. Source/identitas Site dan resource deployment lama tidak diubah. Menyalin kode tidak memindahkan perubahan CMS atau objek media deployment lama.

Root proyek sekarang adalah `~/Documents/Code/teater-gabung-page`. Buka folder ini sebagai workspace dan jalankan semua perintah dari sini. Ringkasan isi, status implementasi, verifikasi terdahulu, dan langkah berikutnya tersedia pada [serah terima proyek](docs/PROJECT-HANDOFF.md).

Next.js **16.4.6** App Router, React **19.3.1**, TypeScript, Node.js **24 LTS**, better-sqlite3 **13.0.3**, SQLite WAL, filesystem lokal. Docker Compose menjalankan satu aplikasi pada `0.0.0.0:3000`, dipublikasikan hanya ke `127.0.0.1:3100`. Nginx berada di host Ubuntu. Tidak memerlukan akun platform, Workers, D1, R2, Access, atau header identitas eksternal.

Desain final tetap memakai aset lokal, navy–ivory–brown, Plus Jakarta Sans, serif khusus detail karya, slider manual, arsip grid, seluruh jenis detail karya, dan CMS `/admin` tanpa tautan admin publik. Profil, karya dan prestasi contoh tetap ditandai. Kontak/sosial resmi yang belum diberikan tetap kosong. Foto pembuka merupakan referensi visual, bukan dokumentasi UKM.

## Lokal

Node 24 dan pnpm 11.25.0. Salin `.env.example` menjadi `.env`, lalu atur:

```dotenv
SITE_URL=http://localhost:3000
ALLOW_HTTP_LOCAL=true
TRUST_PROXY=none
DATA_DIR=./data
```

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm admin:create
pnpm dev
```

Buka `http://localhost:3000`, admin di `/admin`. Tidak ada akun/password bawaan. Password diminta tersembunyi melalui terminal; jangan gunakan argumen shell. `pnpm admin:reset` mengganti password serta mencabut sesi admin tersebut.

Server development memakai Webpack agar stabil pada lingkungan ini. Saat `pnpm dev` aktif, `pnpm test:dev` memeriksa bahwa halaman dan isian login tetap utuh tanpa reload berulang.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:integration
```

Sesudah build, `pnpm test:browser` menjalankan QA Chrome dengan database sementara dan login nyata; `CHROME_BIN` dapat menentukan executable Chrome. `pnpm exec playwright install firefox webkit` menyiapkan engine tambahan untuk `pnpm test:cms-browser` (Chrome, Firefox, WebKit). Browser Safari asli memerlukan pengujian terpisah. `pnpm test:standalone` memeriksa integrasi dan optimasi gambar pada paket standalone lokal. Rincian hasil dan batas verifikasi ada pada [Testing](docs/TESTING.md).

`pnpm build` tidak memerlukan `.env`, database, secret atau koneksi layanan runtime. Instalasi dependency tetap membutuhkan registry npm. Untuk produksi lokal, jalankan migrasi/seed terlebih dahulu lalu `pnpm start`.

## Docker staging

Deployment aktif: **[teater-gabung.briliando.dev](https://teater-gabung.briliando.dev)**. Konfigurasi nyata, port **3101** (3100 dipakai layanan lain), akun admin, backup awal dan hasil pemeriksaan ada pada [catatan deployment VPS](docs/DEPLOYMENT-TEATER-GABUNG.md). Panduan berikut tetap memakai nilai contoh untuk environment baru.

Atur `.env`: `SITE_URL=https://teater-staging.example.com`, `ALLOW_HTTP_LOCAL=false`, `TRUST_PROXY=nginx`, port host dan tag image. Domain harus sesuai dengan contoh Nginx yang Anda pasang sendiri.

```sh
docker compose config --quiet
docker compose build
docker compose up -d
docker compose exec -it app node dist/cli.mjs admin-create
curl --fail http://127.0.0.1:3100/api/health
docker compose logs --tail=100 app
```

Volume `teater_data` menyimpan `/data/teater.sqlite`, WAL/SHM, `/data/uploads`. Jangan menambah replika aplikasi atau menaruh database pada filesystem jaringan. Startup melakukan migrasi sebelum menerima request dan seed idempotent berdasarkan penanda persisten. Jika migrasi gagal, server tidak berjalan.

Panduan lengkap [Ubuntu, Docker, Nginx, HTTPS/SSH tunnel, impor dan operasi](docs/DEPLOY-VPS.md). Contoh Nginx tidak dipasang otomatis.

## Data dan dokumentasi

- [Development, keamanan dan API](docs/DEVELOPMENT.md)
- [Pengelolaan CMS](docs/ADMIN.md)
- [Pengujian dan hasil verifikasi aktual](docs/TESTING.md)
- [Desain yang dikunci](docs/DESIGN.md), [audit style](docs/STYLE-AUDIT.md), [aset](docs/ASSETS.md)
- [Audit UI/UX, pembanding dan penyempurnaan interaksi](docs/UI-UX-AUDIT.md)
- [Instruksi agen](AGENTS.md), [Claude Code](CLAUDE.md)

CMS sekarang memiliki **Cadangkan & pulihkan** untuk ZIP berisi konten/pengaturan dan byte gambar/PDF, dengan cadangan pengaman sebelum restore. Akun admin dan konfigurasi hosting tidak termasuk ZIP. Lihat [panduan admin](docs/ADMIN.md).

Importer CLI tetap menerima format ekspor JSON metadata lama: `{exportedAt, settings:{data,version,updatedAt}, works, achievements, media}` dan direktori berkas dengan key asli. Ada dry-run dan penolakan konflik; tidak menimpa data. Gunakan database kosong sebelum startup untuk impor penuh. JSON tidak berisi byte media, akun admin, atau sesi. Fixture pengujian adalah contoh sintetis dengan format ekspor yang sama, bukan data deployment lama.

**Status data aktual:** ekspor CMS dan objek media lama belum disediakan. Staging memakai konten bawaan bila tidak melakukan impor. Tidak ada klaim data aktual sudah dipindahkan.
