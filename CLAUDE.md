# Konteks Claude Code — versi VPS

Workspace aktif adalah `~/Documents/Code/teater-gabung-page`, terpisah dari source Cloudflare lama. Ringkasan proyek ada pada `docs/PROJECT-HANDOFF.md`.

Ikuti AGENTS.md, README.md, docs/DEVELOPMENT.md dan docs/DEPLOY-VPS.md. Ini salinan mandiri untuk dev/staging VPS, bukan pembaruan Site lama.

Next.js App Router standar, React/TypeScript, Node 24 LTS, MySQL/MariaDB melalui mysql2 dan media filesystem. VPS memakai satu instance Next.js, layanan database privat dan Nginx host. Hostinger memakai MySQL hPanel. Tidak ada Vinext/Vite, Workers, D1/R2, Sites, Cloudflare Access atau header autentikasi platform.

Pertahankan desain final v2.0.1 dan seluruh konten/aset/font; jangan scaffolding UI ulang. Jaga login/password hash, sesi server-side, otorisasi CMS/preview, Zod, origin kanonis, draf/terbit, version conflict 409 dan media yang masih dirujuk. Jangan menambah akun/password default atau auth bypass.

Jalankan typecheck, lint, test, build, integration dan Compose/container sesuai ketersediaan. Migrasi hanya ditambah, bukan diubah. Jangan mengubah resource deployment lama atau layanan VPS lain. Tidak ada deployment atau reload Nginx otomatis. Source tidak memuat perubahan CMS/objek media deployment lama; gunakan importer dengan ekspor dan berkas asli. Laporkan hasil aktual dan batas verifikasi.
