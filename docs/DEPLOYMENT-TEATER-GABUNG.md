# Deployment teater-gabung.briliando.dev

Catatan ini mendokumentasikan rilis SQLite pada VPS. Untuk rilis MySQL/MariaDB, lihat [panduan VPS MySQL](DEPLOY-VPS.md) atau [panduan Hostinger](DEPLOY-HOSTINGER.md).


Target VPS: Ubuntu 24.04 LTS pada `72.60.77.229`, diakses melalui `ssh root@72.60.77.229`. Deployment ini memakai Docker Compose dan Nginx/Certbot yang sudah terpasang. Source Cloudflare lama tidak digunakan.

**Aktif dan terverifikasi pada 19 Oktober 2026.** Healthcheck container dan HTTPS 200; login akun yang diminta berhasil. Sertifikat Let's Encrypt berlaku sampai 17 Januari 2027 dan simulasi renewal lulus. Aplikasi berjalan sebagai UID/GID 1001:1001 dengan restart policy `unless-stopped`.

**Pembaruan 13 Desember 2026.** Rilis aktif `20261213-backup-v2` mengembalikan endpoint `POST /api/admin/backups`. Arsip awal mengecualikan semua folder bernama `backups`, termasuk `app/api/admin/backups`. Route umum admin lalu menjawab 404 untuk permintaan yang sudah terautentikasi. [Skrip pengemasan](../scripts/package-source.py) memilih direktori source secara eksplisit, dan Docker build memeriksa file route. Rilis ini memakai Next.js 16.4.6.

Uji container membuktikan pembuatan dan unduhan ZIP setelah container dibuat ulang. Di domain HTTPS, pembuatan cadangan merespons 202 dan unduhan merespons 200. ZIP berukuran 99.584.642 byte dengan 96 media, dan checksum seluruh isi cocok dengan manifest. Snapshot sebelum update ada di `/opt/teater-gabung-staging/backups/20261213-before-backup-hotfix`. Rilis sebelumnya tersedia untuk rollback image.

| Komponen | Konfigurasi |
|---|---|
| Website | `https://teater-gabung.briliando.dev` |
| CMS | `https://teater-gabung.briliando.dev/admin` |
| Admin | `admin@teatergabung.com`; password tidak dicatat di source/dokumen/image |
| Root deployment | `/opt/teater-gabung-staging` |
| Source rilis pertama | `/opt/teater-gabung-staging/releases/20261019-v1` |
| Source aktif | `/opt/teater-gabung-staging/current` (symlink rilis) |
| Konfigurasi runtime | `/opt/teater-gabung-staging/shared/staging.env`, mode 600 |
| Image rilis pertama | `teater-gabung-vps:20261019-v1` |
| Image aktif | `teater-gabung-vps:20261213-backup-v2` |
| Project Compose | `teater-gabung-vps` |
| Volume permanen | `teater-gabung-vps_teater_data` |
| Upstream Nginx | `127.0.0.1:3101` → container `0.0.0.0:3000` |
| Nginx aplikasi | `/etc/nginx/sites-available/teater-gabung-staging.conf` |
| Sertifikat | `/etc/letsencrypt/live/teater-gabung.briliando.dev/` |
| ACME webroot | `/var/www/teater-gabung-acme` |

Port 3100 sudah dipakai aplikasi lain, sehingga deployment ini memakai **3101**. Origin kanonis adalah HTTPS domain di atas, `ALLOW_HTTP_LOCAL=false`, `TRUST_PROXY=nginx`. Port aplikasi hanya dipublikasikan ke loopback. Cookie admin Secure/HttpOnly/SameSite=Strict; noindex tetap aktif sesuai versi staging.

Konfigurasi yang dapat ditinjau tersedia pada `deploy/teater-gabung.env.example`, `deploy/teater-gabung.briliando.dev.conf`, dan bootstrap `deploy/teater-gabung.briliando.dev-acme.conf`. File contoh tidak memuat password. `.env` setiap rilis mengarah ke konfigurasi di direktori shared, sehingga update source tidak menimpa konfigurasi runtime.

## Status dan log

```sh
ssh root@72.60.77.229
cd /opt/teater-gabung-staging/current
docker compose ps
docker compose logs --tail=100 app
curl --fail http://127.0.0.1:3101/api/health
curl --fail https://teater-gabung.briliando.dev/api/health
```

Reset password lewat terminal interaktif; password tidak menjadi argumen shell:

```sh
docker compose exec -it app node dist/cli.mjs admin-reset
```

Certbot memakai webroot khusus dan menyimpan hook `nginx -t` lalu reload pada renewal sertifikat ini. Timer renewal yang sudah ada tetap digunakan. Uji hanya sertifikat aplikasi ini:

```sh
certbot renew --cert-name teater-gabung.briliando.dev --dry-run --no-random-sleep-on-renew
```

## Backup, restore dan update

Sebelum update, dari direktori `current`, pilih nama backup yang belum ada:

```sh
docker compose exec app node dist/cli.mjs backup /data/backups/SEBELUM_UPDATE
docker compose cp app:/data/backups/SEBELUM_UPDATE /opt/teater-gabung-staging/backups/SEBELUM_UPDATE
chmod -R go-rwx /opt/teater-gabung-staging/backups/SEBELUM_UPDATE
```

CLI memakai SQLite backup API dan writer lock, termasuk media terdaftar. Cadangan database mencakup hash password: simpan privat dan salin ke lokasi terlindungi di luar VPS. Jangan menyalin file SQLite aktif. Panduan restore/checksum ke **volume baru yang terpisah**, impor JSON/media, dan pemulihan database ada di [DEPLOY-VPS.md](DEPLOY-VPS.md).

Backup awal tersedia pada `/opt/teater-gabung-staging/backups/20261019-initial` serta `/data/backups/20261019-initial` di volume utama. Salinan privat di Mac ada pada `backups/vps-20261019-initial/` dalam workspace; diabaikan Git, Docker dan arsip source, dengan checksum manifest terverifikasi. Restore awal diuji memakai volume `teater-gabung-restore-20261019-v1_teater_data`; integrity check lulus, delapan entri dan akun admin dipertahankan, sesi tidak aktif. Tidak ada container restore yang dibiarkan berjalan.

Backup host privat mode 700/600 tidak dapat dibaca UID 1001 melalui bind mount tanpa penyesuaian. Untuk restore sebagai UID aplikasi, gunakan salinan backup di volume utama dengan mount **read-only**, seperti pengujian aktual berikut (ganti nama project baru untuk ulangan):

```sh
docker compose -p teater-gabung-restore-baru run --rm -T \
  -v teater-gabung-vps_teater_data:/source:ro \
  app node dist/cli.mjs restore /source/backups/20261019-initial /data
```

Jangan mengulang restore ke target yang sudah berisi data; CLI sengaja menolaknya.

Untuk update, kirim source bersih ke direktori rilis baru; jangan kirim `.env`, DB, uploads, backup, node_modules atau build Mac. Buat symlink `.env` rilis baru ke `../../shared/staging.env`, bangun image dengan tag baru, lalu simpan tag sebelumnya sebelum mengubah `APP_IMAGE` dalam konfigurasi shared. Jalankan dari rilis baru dengan project `teater-gabung-vps` yang sama:

```sh
docker compose config --quiet
docker compose build
docker compose up -d --no-deps --wait app
curl --fail http://127.0.0.1:3101/api/health
```

Sesudah sehat, alihkan symlink `current` ke rilis tersebut. Konfigurasi Nginx tidak perlu diubah bila domain dan port tetap. Jangan menghapus volume, menjalankan `down -v`, atau melakukan prune saat update.

Untuk rollback image, kembalikan `APP_IMAGE` ke tag sebelumnya yang telah disimpan, lalu `docker compose up -d --no-deps --no-build --wait app`. **Rollback image tidak membatalkan migrasi skema**; bila tidak kompatibel, pulihkan DB dan media dari backup sebelum migrasi ke volume terpisah dan verifikasi bersama image lama. Rilis pertama belum memiliki image aplikasi sebelumnya untuk rollback.

## Data dan batas deployment

Database VPS dimulai dengan konten bawaan berlabel contoh. Saat perbaikan backup 13 Desember 2026, database berisi 19 entri konten dan 96 media. Volume yang sama dipakai sesudah pembaruan. Desain publik v2.0.1, aset, font dan status staging/noindex mengikuti source aktif.

## Pemeriksaan deployment aktual

- Instalasi frozen, typecheck, lint (0 error/21 warning), 26 unit/SQLite tests, build, integrasi HTTP dan integrasi standalone lulus pada source lokal terbaru.
- `pnpm test:container` lulus dengan Docker di VPS: build Linux, startup/migrasi/seed, optimizer gambar, login nyata, perubahan profil, unggahan PDF, dan persistensi profil/media/sesi setelah container dihentikan serta dibuat ulang. Perintah Docker suite diteruskan melalui SSH, dan port QA hanya diakses lewat SSH tunnel. `TEST_APP_IMAGE` memilih tag image yang kemudian dipakai deployment utama; QA menggunakan project/volume terpisah.
- Volume QA `teater-qa-9452e076_teater_data` dipertahankan; container/jaringan QA dihentikan. Volume restore juga dipertahankan. Tidak ada volume layanan lain yang dihapus.
- Browser Chrome pada domain HTTPS: desktop 1440×1000 dan mobile 390×844, slider manual/menu, tanpa overflow/tautan admin publik, login sebenarnya, cookie Secure/HttpOnly/SameSite=Strict, CSRF salah-origin ditolak dan logout mencabut sesi. Screenshot privat lokal berada di `tests/results/deployment/` dan tidak dikirim ke image/source archive.
- HTTP dialihkan ke HTTPS. Seluruh enam detail karya, galeri, prestasi, healthcheck dan robots berhasil; admin/preview/API anonim terlindungi. Noindex tetap aktif.
- Backup/restore awal Linux dan checksum salinan lokal lulus. Media aktual VPS masih kosong; persistensi unggahan diuji pada volume QA.
- Checksum seluruh file Nginx yang ada sebelum deployment tetap cocok. Lima container layanan lama mempertahankan ID, waktu start dan restart count yang sama. Hanya vhost/sertifikat baru milik aplikasi ini yang ditambahkan; Nginx menjalani reload setelah validasi konfigurasi.
- Build awal dikirim sebagai `artifacts/teater-gabung-deploy-20261019-v1.tar.gz` (SHA-256 `c28041d8f017790fe0597397284784a8688847664fbfb5b87a2aac5994447a7c`). Arsip tersebut adalah snapshot sebelum laporan deployment ini ditambahkan. Dokumen hasil akhir disalin ke source rilis VPS setelah verifikasi.
