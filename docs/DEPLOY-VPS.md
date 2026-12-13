# Ubuntu + Docker Compose + Nginx host

Versi dev/staging mandiri, satu instance Node.js 24/Next.js, SQLite WAL dan media lokal. Jalankan semua perintah dari root **proyek `teater-gabung-page/`**. Jangan jalankan script deployment source lama. Panduan ini tidak menyentuh akun/resource Cloudflare, Site lama, atau konfigurasi layanan VPS lain. Pemasangan/reload host di bawah adalah tindakan manual operator, tidak dijalankan aplikasi.

Instalasi aktual pada `teater-gabung.briliando.dev` sudah memakai port host **3101**, sebab 3100 digunakan layanan lain. Path rilis, volume, konfigurasi, backup dan hasil verifikasi deployment tercatat di [DEPLOYMENT-TEATER-GABUNG.md](DEPLOYMENT-TEATER-GABUNG.md). Nilai contoh di bawah ditujukan untuk environment baru.

## Persiapan Ubuntu

Gunakan Ubuntu yang masih didukung, Docker Engine dan plugin Compose v2 dari [panduan resmi Docker Ubuntu](https://docs.docker.com/engine/install/ubuntu/), serta Nginx host. Gunakan path terpisah, misalnya `/opt/teater-gabung-staging`; pilih hostname yang belum dipakai server block lain. Ganti seluruh `VPS_IP`, `SSH_USER`, dan `teater-staging.example.com` dengan data sendiri. Jangan arahkan nama project/volume ke layanan lain.

```sh
docker version
docker compose version
nginx -v
```

Dari root proyek, buat arsip dengan Python 3. Skrip memilih direktori source secara eksplisit, mengecualikan data runtime, dan memeriksa keberadaan route cadangan CMS sebelum arsip dikirim.

```sh
python3 scripts/package-source.py /tmp/teater-gabung-page-source.tar.gz
scp /tmp/teater-gabung-page-source.tar.gz SSH_USER@VPS_IP:~/
```

Pada VPS buat direktori aplikasi yang dimiliki operator lalu ekstrak arsip di sana. Jangan mengekstraknya di root konfigurasi host atau direktori aplikasi lain.

## Konfigurasi dan startup

Salin `.env.example` → `.env`, izin `chmod 600 .env`. Isi:

| Variabel | HTTPS staging | HTTP melalui SSH tunnel |
|---|---|---|
| SITE_URL | `https://teater-staging.example.com` | `http://localhost:3100` |
| ALLOW_HTTP_LOCAL | `false` | `true` |
| TRUST_PROXY | `nginx` | `none` bila tunnel langsung ke aplikasi |
| HOST_PORT | `3100`, boleh port kosong lain | sama dengan tujuan tunnel |
| APP_IMAGE | tag unik, mis. `teater-gabung-vps:20261019` | tag yang dipakai |
| DATA_DIR | hanya pnpm lokal; Compose menetapkan `/data` | sama |

SITE_URL adalah origin tepat, tanpa path/slash akhir. Tidak ada secret autentikasi global atau NEXT_PUBLIC_* yang perlu diisi. Password akun dikelola CLI, sesi hanya server-side. Noindex metadata/header/robots selalu aktif pada versi staging; autentikasi tetap wajib.

```sh
docker compose config --quiet
docker compose build
```

Jika **belum ada ekspor/media aktual**, lanjut startup berikut. Jika ada, lakukan bagian impor sebelum `up` agar database belum berisi seed.

```sh
docker compose up -d
docker compose exec -it app node dist/cli.mjs admin-create
curl --fail http://127.0.0.1:3100/api/health
docker compose ps
docker compose logs --tail=100 app
```

Buka `/admin`. Email/username dan password baru diminta interaktif; tidak ada akun bawaan. Jangan memasukkan password ke argumen, env image, Dockerfile atau log. Reset:

```sh
docker compose exec -it app node dist/cli.mjs admin-reset
```

Entrypoint melakukan migrasi lalu seed idempotent sebelum server menerima request. Migrasi gagal menghentikan startup; restart policy `unless-stopped` tidak melewati kegagalan tersebut. Jangan menaikkan replika. Log ke stdout/stderr dengan rotasi Docker. Healthcheck tidak membuka informasi sensitif.

Volume default project ini bernama `teater-gabung-vps_teater_data`; menyimpan DB `/data/teater.sqlite`, WAL/SHM dan `/data/uploads`. Tidak ada byte unggahan di public/build/image. Image berjalan UID/GID 1001:1001. Named volume baru mewarisi kepemilikan `/data` dari image. Untuk bind mount, buat direktori sendiri dan `chown 1001:1001` direktori aplikasi tersebut sebelum startup; jangan mengubah direktori layanan lain atau memakai chmod 777. Bila menggunakan volume lama dengan owner lain, hentikan app dan koreksi owner hanya volume tersebut melalui container pemeliharaan. Disk/volume harus lokal, bukan NFS.

## Tanpa domain: SSH tunnel

Gunakan kolom HTTP di atas, lalu:

```sh
ssh -N -L 3100:127.0.0.1:3100 SSH_USER@VPS_IP
```

Buka **http://localhost:3100** pada browser lokal, bukan IP publik. Host port Docker hanya bind loopback VPS. Ini pengujian HTTP eksplisit dengan login asli; tidak ada bypass. Bila port lokal berbeda, ubah SITE_URL agar cocok dengan URL browser dan recreate app. HTTP ke domain/IP non-loopback ditolak konfigurasi.

`deploy/nginx-local-http.conf` adalah alternatif Nginx loopback `127.0.0.1:8080`; untuk itu SITE_URL=`http://localhost:8080`, TRUST_PROXY=`nginx`, tunnel port 8080. Jangan publikasikan HTTP login ke internet.

## HTTPS staging dan server block baru

Pastikan DNS domain staging menunjuk VPS, port 80/443 tersedia melalui firewall yang sudah dikelola operator, dan tidak ada server block dengan server_name yang sama. Pertahankan port app 3100 tertutup dari jaringan. Topologi yang didukung: klien → **satu Nginx host** → loopback Docker → aplikasi. Nginx menimpa Host, X-Forwarded-Host, X-Forwarded-Proto, X-Real-IP dan X-Forwarded-For; aplikasi hanya memakai X-Real-IP valid untuk rate limit. Jangan menaruh proxy/CDN tambahan tanpa meninjau kepercayaan IP.

Jika sudah ada sertifikat valid domain ini, langsung gunakan `deploy/nginx-staging.conf`. Jika belum, bootstrap ACME dengan file **baru** khusus aplikasi:

1. Instal Certbot sesuai distribusi menggunakan [panduan resmi](https://certbot.eff.org/instructions). Siapkan `/var/www/teater-gabung-acme` yang dapat dibaca Nginx.
2. Ganti domain pada `deploy/nginx-acme-http.conf`. Salin ke `/etc/nginx/sites-available/teater-gabung-staging.conf` yang belum digunakan; aktifkan melalui symlink dengan nama sama. Jangan menimpa file server block yang sudah ada.
3. Periksa konfigurasi dan lakukan reload sendiri setelah meninjau hasil:

```sh
sudo nginx -t
sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/teater-gabung-acme -d teater-staging.example.com
```

4. Setelah sertifikat tersedia, ganti **file aplikasi yang baru dibuat tersebut** dengan isi `deploy/nginx-staging.conf`. Lengkapi domain, path sertifikat, dan port upstream jika HOST_PORT diubah. Periksa lalu reload sendiri. Pertahankan location ACME untuk renewal.

```sh
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

Contoh menyediakan lokasi khusus `/api/admin/restores` dengan batas ZIP 1 GiB dan `proxy_request_buffering off`. Lokasi lain menerima multipart sampai 11 MiB (file app maksimal 10 MiB, overhead app 128 KiB), HTTP/1.1, streaming tanpa proxy buffering, timeout 120 detik, dan tanpa proxy cache termasuk login/CMS/API/preview. Jangan mewariskan konfigurasi cache dari server lain. Cookie HTTPS Secure/HttpOnly/SameSite=Strict memakai prefix __Host-. Uji publik tanpa login, redirect `/admin`, penolakan API anonim, login, simpan draf, preview dan upload. Aplikasi tidak pernah memasang atau reload konfigurasi Nginx otomatis.

## Impor konten dan media deployment lama

Source ZIP hanya memuat kode/aset bawaan/contoh. **Data aktual belum dipindahkan.** Input yang dibutuhkan:

- JSON dari **Cadangkan konten** CMS lama (termasuk exportedAt, settings `{data,version,updatedAt}`, works, achievements, media).
- Direktori berkas media asli, nama file tepat sama dengan `media[].id`/key objek lama; bukan nama asli upload. Pertahankan byte dan MIME. JSON saja tidak cukup.

Fixture sintetis `tests/fixtures/cms-export.json` dan `tests/fixtures/media/` mengikuti format nyata endpoint ekspor lama. Importer mempertahankan ID, slug, status, urutan, version, timestamp, nama/MIME/ukuran dan URL `/media/[key]`. Validasi seluruh data/byte, key, ukuran, referensi dan konflik dilakukan sebelum commit. Konflik apa pun membatalkan impor; tidak ada overwrite diam-diam. Dry-run tidak menulis konten/media, tetapi migrasi sebelumnya membuat skema database target.

Untuk impor penuh, gunakan **volume baru milik staging ini sebelum startup**; jika staging sudah berisi data, gunakan project Compose baru untuk meninjau hasil. Jangan menghapus volume staging aktif untuk memaksa impor. Direktori input contoh di host `/opt/teater-import` berisi `content.json` dan `media/`, read-only:

```sh
docker compose run --rm app node dist/cli.mjs migrate
docker compose run --rm -v /opt/teater-import:/import:ro app node dist/cli.mjs import /import/content.json /import/media --dry-run
docker compose run --rm -v /opt/teater-import:/import:ro app node dist/cli.mjs import /import/content.json /import/media
docker compose up -d
docker compose exec -it app node dist/cli.mjs admin-create
```

Seed startup melihat penanda impor dan tidak menambah contoh. Impor tidak membawa akun/sesi lama. Jalankan admin-create sesudah impor. Untuk pnpm lokal:

```sh
pnpm db:migrate
pnpm content:import /path/content.json /path/media --dry-run
pnpm content:import /path/content.json /path/media
```

## Backup konsisten

```sh
docker compose exec app node dist/cli.mjs backup /data/backups/20261019-before-update
mkdir -p backups
docker compose cp app:/data/backups/20261019-before-update ./backups/20261019-before-update
```

Tujuan harus belum ada. CLI mengambil `BEGIN IMMEDIATE` pada koneksi writer, memakai **SQLite online backup API pada koneksi reader terpisah**, lalu menyalin seluruh media terdaftar saat penulisan ditahan. WAL committed ikut tercakup. Hanya file snapshot backup dinormalisasi ke journal DELETE dan diperiksa integritasnya agar portabel tanpa WAL/SHM, termasuk saat sumber restore dipasang read-only. Database aplikasi tetap WAL. Manifest SHA-256 mencakup DB dan media. Tidak sekadar menyalin SQLite aktif; WAL/SHM tidak perlu disalin manual. Backup gagal jika ada file terdaftar yang hilang. Untuk data besar, hentikan app dan jalankan container pemeliharaan dengan volume sama:

```sh
docker compose stop app
docker compose run --rm app node dist/cli.mjs backup /data/backups/20261019-maintenance
docker compose up -d
```

Simpan salinan backup ke lokasi lain, bukan hanya disk/volume VPS yang sama. Backup DB lengkap berisi hash password dan sesi; jaga aksesnya, gunakan transfer/penyimpanan terlindungi. Ekspor JSON metadata lama bukan backup byte media atau akun. ZIP baru pada menu Cadangkan & pulihkan menyertakan byte media dan pengaturan website, tetapi tetap tidak membawa akun, sesi, source atau konfigurasi hosting. CLI tidak menimpa backup lama.

## Restore ke lingkungan sementara

Restore hanya menerima direktori kosong (subdirektori uploads kosong dari image diperbolehkan), memverifikasi checksum dan integrity_check, memeriksa seluruh media terdaftar, lalu mencabut sesi login. Tidak menimpa DB aktif. Contoh berikut memakai **project/volume terpisah** dan port lain; sesuaikan absolute path backup:

```sh
docker compose -p teater-gabung-restore run --rm -v /opt/teater-gabung-staging/backups:/backup:ro app node dist/cli.mjs restore /backup/20261019-before-update /data
docker compose -p teater-gabung-restore run -d --name teater-gabung-restore-review --publish 127.0.0.1:3200:3000 -e SITE_URL=http://localhost:3200 -e ALLOW_HTTP_LOCAL=true -e TRUST_PROXY=none app
curl --fail http://127.0.0.1:3200/api/health
docker logs --tail=100 teater-gabung-restore-review
```

Tunnel port 3200 dan periksa login (password akun dari backup), konten, file, semua jenis detail dan preview. Hentikan hanya container review dengan `docker stop teater-gabung-restore-review`. Volume restore tetap ada untuk pemeriksaan; jangan menghapus volume utama.

Bind mount backup harus dapat dibaca UID/GID aplikasi 1001:1001. Bila backup host disimpan privat oleh root, gunakan salinan dari volume sumber yang dimount read-only seperti contoh pada catatan deployment aktual, atau siapkan salinan pemulihan dengan ownership 1001 dan mode 700/600. Jangan membuka akses backup dengan chmod 777.

Pemulihan staging sebenarnya: hentikan aplikasi, ambil backup kondisi terakhir bila masih mungkin, verifikasi backup pada environment sementara, lalu arahkan **mount volume aplikasi ini** ke volume hasil restore yang sudah diperiksa atau lakukan restore pada volume baru. Pertahankan volume lama untuk rollback investigasi. Ganti hanya volume app ini di Compose dan recreate app. Jangan menyalin DB aktif atau mencampur DB dari satu backup dengan media backup lain. Jalankan migrasi sesuai image yang dipilih; schema lebih baru mungkin tidak cocok dengan image lama.

## Update dan rollback

Gunakan tag image unik dan project/volume yang sama. Sebelum update, backup konsisten dan simpan image lama dengan tag yang tidak ditimpa. Perbarui source dan `.env` APP_IMAGE ke tag rilis baru, lalu:

```sh
docker compose config --quiet
docker compose build
docker compose up -d --no-deps app
docker compose ps
curl --fail http://127.0.0.1:3100/api/health
docker compose logs --tail=100 app
```

**Jangan menjalankan `docker compose down -v`, `volume rm`, atau prune volume pada update normal.** Stop/recreate tidak menghapus DB, media, atau sesi. `pnpm test:container` membuktikan perilaku ini pada project QA terpisah ketika Docker tersedia.

Rollback kode: ubah APP_IMAGE pada `.env` ke tag sebelumnya yang masih ada, lalu:

```sh
docker compose up -d --no-deps --no-build app
curl --fail http://127.0.0.1:3100/api/health
docker compose logs --tail=100 app
```

Rollback image **tidak membatalkan migrasi skema**. Periksa kompatibilitas lebih dahulu. Bila tidak kompatibel, pulihkan DB **dan media** dari backup sebelum migrasi ke volume baru; uji bersama image lama pada lingkungan sementara, baru alihkan aplikasi. Perubahan CMS sejak backup tidak otomatis ikut pulih.

## Pemeriksaan instalasi

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:integration
docker compose config --quiet
pnpm test:container
```

Test container membangun image, login nyata, menyimpan profil/upload, stop/remove container, membuat ulang dengan volume sama, lalu memeriksa profil/media/sesi. Menggunakan project/tag QA acak, port default 3199 (`TEST_HOST_PORT` dapat diubah), dan tidak menghapus volume. Jalankan tanpa menyentuh layanan lain. Verifikasi manual browser desktop/mobile sesuai TESTING.md. Hasil pada lingkungan penyiapan source dicatat di dokumen tersebut; jangan menganggap langkah yang terhalang akses sudah lulus.
