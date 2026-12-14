# Panduan agen — Teater Gabung MySQL

Root workspace mandiri: `~/Documents/Code/teater-gabung-page`. Jalankan perintah dari root ini; jangan memakai folder proyek Cloudflare lama. Baca `docs/PROJECT-HANDOFF.md` untuk status penyerahan dan batas verifikasi.

Baca README.md, docs/DEVELOPMENT.md, docs/DESIGN.md, docs/STYLE-AUDIT.md, dan docs/DEPLOY-VPS.md sebelum perubahan besar.

## Produk dan desain v2.0.1

- Bahasa UI Indonesia. Pertahankan desain final, CSS, margin, proporsi, semua aset/font lokal dan responsivitas.
- Navy/ivory/brown; Plus Jakarta Sans untuk seluruh UI termasuk CMS dan header/footer detail. Cormorant Garamond/Source Serif 4 hanya judul/isi detail karya.
- Urutan: hero foto → profil/sejarah → slider kartu editorial → prestasi → kontak/footer.
- Slider horizontal manual dengan swipe/scroll-snap, tanpa autoplay. `/galeri` tetap grid.
- Jangan menambah tautan admin publik, visi-misi, pengurus per periode atau panel “2000 / Awal perjalanan sebagai UKM”.
- Pertahankan detail cerpen, puisi, lakon, lukisan, musik/video, album/lightbox dan PDF.
- Jangan menciptakan prestasi, narahubung atau akun sosial resmi. Penanda konten contoh wajib dipertahankan.

## Arsitektur

- Next.js App Router standar pada Node 24 LTS, React/TypeScript. Output standalone.
- MySQL/MariaDB melalui mysql2. Gunakan prepared statement, transaksi InnoDB dan penguncian writer CMS.
- Migrasi aktif di db/mysql dan tercatat checksum. Tambahkan SQL bernomor untuk perubahan skema. Pertahankan migrasi SQLite historis di drizzle/.
- Media di luar public/build, URL `/media/[key]`. Docker satu aplikasi, volume media `/data`, database MariaDB privat di volume terpisah, host loopback port 3100. Hostinger memakai MySQL hPanel dan DATA_DIR persisten di luar direktori rilis.
- Tidak ada ketergantungan Sites/Cloudflare, plugin Vite, header identitas platform, atau bypass lokal. Jangan mengubah Site/resource lama.
- Semua admin/preview/API/upload diotorisasi server dengan sesi MySQL. Password scrypt; akun/reset melalui CLI interaktif (opsi SQL admin privat untuk Hostinger), tidak ada password bawaan.
- Mutasi wajib origin kanonis dari konfigurasi tervalidasi, Zod, parameter binding, optimistic versioning 409. Draf tidak boleh bocor melalui halaman/API publik.
- Jangan percaya Host/X-Forwarded-* untuk origin. Dalam topologi tunggal, hanya X-Real-IP yang ditimpa Nginx dipakai rate limit. Aplikasi tidak boleh dipublikasikan langsung ke jaringan.
- Cookie HttpOnly, SameSite=Strict, Secure HTTPS. HTTP hanya loopback dengan ALLOW_HTTP_LOCAL=true dan tetap login sungguhan.
- Teks dirender sebagai teks React, tanpa HTML mentah. Secret/sesi tidak dikirim ke browser atau NEXT_PUBLIC_*.
- `.env`, dump SQL privat, unggahan, backup dan state lokal dilarang di Git/image context.

## Verifikasi dan operasi

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm admin:create
pnpm typecheck
pnpm lint
# Isi TEST_MYSQL_PORT dan TEST_MYSQL_USER pada server QA terpisah.
pnpm test
pnpm build
pnpm test:integration
docker compose config --quiet
pnpm test:container
```

Test integrasi menggunakan database/media sementara dan login/session nyata. Test container menggunakan project/volume QA terpisah. Lakukan QA desktop/mobile bila browser tersedia; laporkan keterbatasan pengujian dengan tepat.

Deploy VPS hanya jika diminta. Jangan mengubah layanan host lain, memasang Nginx/reload host atau menghapus volume otomatis. Update normal tidak menghapus volume. Backup operator memakai snapshot SQL dan media yang konsisten di bawah writer lock. Rollback image tidak membatalkan migrasi. Jangan mengklaim data aktual dipindahkan tanpa ekspor dan byte media lengkap.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
