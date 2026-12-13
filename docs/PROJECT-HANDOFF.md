# Serah terima proyek — Teater Gabung Page

Salinan untuk repositori Git lokal, 13 Desember 2026. Root proyek berada di:

```text
/Users/briliandosimarmata/Documents/Code/teater-gabung-page
```

Buka folder ini sebagai workspace Codex/Claude/editor. Semua perintah development dan Docker dijalankan dari root ini. Source awal sebelumnya berada pada subfolder `vps/` di proyek Cloudflare; subfolder tersebut sudah dipindahkan, bukan menjadi salinan aktif kedua. Source Cloudflare lama tetap berada di `~/Documents/teater-gabung-cloudflare` dan tidak diedit atau diterbitkan ulang oleh pemisahan ini.

## Isi folder

Salinan ini berisi source, aset, konfigurasi contoh, dan dokumentasi. Paket distribusi lama tercatat sebagai riwayat dan tersedia di workspace asal.

| Lokasi | Isi |
|---|---|
| `README.md` | Teknologi, fitur, setup lokal dan startup staging |
| `AGENTS.md`, `CLAUDE.md` | Instruksi pengembangan dan batas perubahan |
| `app/`, `components/`, `hooks/`, `lib/` | App Router, UI final v2.0.1, CMS, autentikasi, penyimpanan dan operasi data |
| `db/`, `drizzle/` | Skema Drizzle, adapter SQLite, migrasi awal dan migrasi admin/sesi |
| `public/`, `vendor/`, `licenses/` | Aset asli, CSS pendukung dan lisensi; font dibundel dari dependency Fontsource |
| `Dockerfile`, `compose.yaml`, `.dockerignore` | Image standalone, satu instance, volume permanen dan healthcheck |
| `.env.example`, `.nvmrc`, `.npmrc` | Contoh konfigurasi runtime dan ketentuan Node/pnpm |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | Perintah proyek dan dependency terkunci |
| `deploy/` | Contoh Nginx HTTPS, bootstrap ACME dan HTTP loopback |
| `scripts/` | CLI migrasi/seed/admin/impor/backup/restore, entrypoint, healthcheck dan persiapan runtime |
| `tests/` | Pengujian konten, password/sesi, SQLite, integrasi, container, serta fixture ekspor/media |
| `artifacts/teater-gabung-page-source.tar.gz` | Arsip bersih setelah pemindahan dan pembaruan dokumentasi |
| `artifacts/teater-gabung-page-source.tar.gz.sha256` | Checksum arsip terbaru |
| `artifacts/history/` | Arsip source VPS sebelum pemindahan, beserta checksum aslinya |

`artifacts/` merupakan paket distribusi lokal, diabaikan Git dan Docker build context serta tidak dimasukkan lagi ke dalam arsip baru. Source di root folder ini adalah acuan untuk perubahan selanjutnya; arsip tidak diperbarui otomatis ketika source diedit.

## Peta dokumentasi

- [Development](DEVELOPMENT.md): arsitektur, API, validasi, sesi, proxy dan konsistensi penyimpanan.
- [Deployment VPS](DEPLOY-VPS.md): Ubuntu, Docker Compose, Nginx, HTTPS, SSH tunnel, impor, backup/restore, update dan rollback.
- [Admin](ADMIN.md): login, pengelolaan konten, draf/terbit, preview, media dan ekspor.
- [Testing](TESTING.md): cakupan, perintah dan hasil verifikasi saat implementasi awal.
- [Design](DESIGN.md): desain final yang dikunci.
- [Style audit](STYLE-AUDIT.md): kesesuaian tampilan v2.0.1.
- [Audit UI/UX](UI-UX-AUDIT.md): pembanding, kategori URL, aksesibilitas dan pemulihan editor; hasil pengujian terbaru ada pada TESTING.md.
- [Assets](ASSETS.md): sumber aset, font, ikon dan lisensi.
- [Deploy](DEPLOY.md): pengarah ke panduan VPS yang aktif.

## Arsitektur dan identitas deployment

Implementasi memakai Next.js App Router pada Node 24 LTS, React/TypeScript, SQLite better-sqlite3 dengan WAL, serta media filesystem di luar public/build. Login admin memakai password scrypt dan sesi server-side SQLite; tidak ada akun bawaan. Desain dan konten bawaan v2.0.1 dipertahankan.

Nama folder baru **tidak mengubah** nama package, tag image, project Compose atau nama volume. Identitas yang sudah ditentukan tetap:

- Package/project Compose: `teater-gabung-vps`.
- Image contoh: `teater-gabung-vps:local`, dapat diatur lewat `APP_IMAGE`.
- Volume default: `teater-gabung-vps_teater_data`.
- Database container: `/data/teater.sqlite`, termasuk WAL/SHM pada volume yang sama.
- Unggahan container: `/data/uploads`.
- Port aplikasi container: `0.0.0.0:3000`; publikasi host hanya `127.0.0.1:3100` secara default.
- Nginx berjalan di host Ubuntu, bukan container tambahan.

Pemisahan source tidak membuat container, memindahkan volume runtime, mengubah resource Cloudflare, memasang Nginx atau melakukan deployment.

## Status verifikasi

**13 Desember 2026.** Rilis VPS `20261213-backup-v2` memperbaiki 404 cadangan CMS dan memperbarui Next.js ke 16.4.6. Unduhan ZIP melalui HTTPS lulus verifikasi checksum. Lihat [catatan deployment](DEPLOYMENT-TEATER-GABUNG.md) untuk snapshot, penyebab, dan hasil pengujian.

**Deployment VPS aktif pada 19 Oktober 2026:** [teater-gabung.briliando.dev](https://teater-gabung.briliando.dev), CMS `/admin`, akun `admin@teatergabung.com` sudah dibuat sesuai instruksi pengguna melalui CLI interaktif. Password tidak dicatat pada source/dokumen. Source aktif berada di `/opt/teater-gabung-staging/current`, upstream loopback **3101**, volume `teater-gabung-vps_teater_data`. Build Linux, startup/health, persistensi container, HTTPS/renewal, login browser desktop/mobile, backup dan restore terpisah lulus. Layanan lain mempertahankan konfigurasi/container awal. Rincian dan perintah operasional ada pada [catatan deployment](DEPLOYMENT-TEATER-GABUNG.md) dan bagian terbaru [Testing](TESTING.md). Data lama belum dimigrasikan; VPS memakai konten bawaan.

### Riwayat sebelum deployment

Audit CMS mobile berikutnya sudah diterapkan: header/menu tetap, drawer, penjagaan isian, dropdown Radix, dialog pustaka media, serta backup/restore ZIP dengan cadangan pengaman. Migrasi baru `0002_cms_transfers.sql` sudah diterapkan di lokal. Tidak ada restore pada data lokal, pembuatan akun admin aktual, atau deploy. Rincian ada pada [audit CMS](CMS-MOBILE-AUDIT.md), [panduan admin](ADMIN.md), dan hasil terbaru di [TESTING](TESTING.md). Server development tetap `http://localhost:3000`; data lokal mempertahankan enam karya dan nol unggahan. Arsip distribusi lama tidak dibangun ulang.

Audit lanjutan ukuran kontrol dan motion pada 19 Oktober 2026 sudah diterapkan dengan persetujuan pengguna: target kontrol nyata 44 px, label 13–16 px, hamburger sampai 1024 px, dan hero/menu/lightbox memakai animasi CSS singkat yang mengikuti reduced motion. Perluasan area klik yang menutupi logo tablet serta penempatan kolom daftar CMS ponsel sudah diperbaiki. Keputusan ada pada [UI/UX](UI-UX-AUDIT.md); bukti QA browser, performa lokal dan batas Docker ada pada bagian awal [TESTING.md](TESTING.md). Arsip distribusi lokal tidak diperbarui otomatis oleh perubahan source ini.

Pemeriksaan lokal berikutnya pada 19 Oktober 2026 berhasil memasang dependency penuh setelah lockfile dibangun ulang melalui pnpm, menjalankan migrasi/seed dan server development pada `http://localhost:3000`. Instalasi frozen, typecheck, lint (tanpa error), seluruh 19 tes, build produksi dan integrasi HTTP **lulus**. Smoke test Chrome desktop/mobile pada beranda, galeri, slider, menu dan login juga lulus. Tidak ada akun admin lokal bawaan; buat melalui CLI interaktif. Rincian hasil terbaru dan batas cakupannya ada pada bagian pertama [TESTING.md](TESTING.md). Container/persistensi volume dan Nginx/HTTPS tidak diuji ulang pada pemeriksaan lokal tersebut.

Pada implementasi awal, 13 tes tanpa native SQLite lulus; lint tanpa error; validasi Compose, bundling CLI dan pemeriksaan SQL SQLite juga lulus. CSS/aset/konten bawaan dan migrasi awal dibandingkan dengan source lama dan identik.

Instalasi dependency penuh, typecheck penuh, build pada versi target, tes SQLite/HTTP lengkap, container/persistensi, serta QA browser belum dinyatakan lulus dalam laporan awal. Saat itu akses npm/DNS dan Docker dibatasi. Ini catatan historis; kemampuan lingkungan saat pemeriksaan berikutnya harus diperiksa kembali. Lihat [TESTING.md](TESTING.md) untuk rincian dan perintah.

Pemindahan folder memverifikasi checksum seluruh 176 file source sebelum pembaruan dokumentasi, mempertahankan arsip lama beserta checksum, serta memeriksa kelengkapan paket baru. Validasi Compose dari root baru dan pemeriksaan sintaks skrip entrypoint/healthcheck/persiapan runtime lulus. Pemindahan ini bukan pengujian ulang runtime aplikasi.

## Konfigurasi dan data yang masih dibutuhkan

- VPS aktual sudah dikonfigurasi; untuk environment baru buat `.env` sendiri dari `.env.example` dan isi origin kanonis, mode proxy, port serta tag image sesuai target.
- Domain, sertifikat dan akun admin VPS sudah terpasang. Untuk pengujian environment lain tanpa domain, ikuti SSH tunnel HTTP loopback dengan konfigurasi eksplisit.
- Pembuatan/reset admin tambahan tetap melalui CLI interaktif; jangan memasukkan password ke argumen, source, image atau log.
- Ekspor CMS dan objek media deployment lama belum disediakan. Data aktual **belum dimigrasikan**. Staging memakai konten bawaan bila tidak melakukan impor.
- Importer memerlukan JSON ekspor CMS dan direktori media dengan key asli. Gunakan dry-run dan target kosong; konflik tidak ditimpa diam-diam.
- `node_modules`, build, `.env` aktual, database, unggahan runtime dan backup runtime tidak disertakan pada source ini.

Untuk memulai, ikuti [README](../README.md). Untuk VPS, ikuti [DEPLOY-VPS.md](DEPLOY-VPS.md). Jangan menggunakan perintah deployment Cloudflare lama untuk proyek ini.
