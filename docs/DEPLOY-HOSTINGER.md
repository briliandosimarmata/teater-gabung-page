# Hostinger Web App dengan MySQL

Teater Gabung memakai satu aplikasi Node.js 24, MySQL Hostinger dan direktori media privat yang persisten. Source ZIP dan dump `.sql` diunggah melalui menu yang berbeda.

## 1. Buat database dan impor SQL

Di hPanel, buka **Websites → Manage site → Databases**. Buat database kosong beserta user, atau pilih **Import data from a file** saat membuat database. Pilih `teater-gabung-mysql-starter.sql`. File berisi skema dan konten contoh, tanpa akun. Jika database sudah dibuat dan masih kosong, gunakan **Import data** atau tab **Import** di phpMyAdmin. Catat nama DB serta username lengkap dengan prefiks hPanel. [Dokumentasi impor Hostinger](https://www.hostinger.com/support/how-to-import-a-database-from-the-hostinger-dashboard/)

Untuk menyiapkan file sendiri dari repositori gunakan `pnpm db:schema-sql /path/baru.sql` untuk skema kosong, atau jalankan migrasi dan seed pada DB lokal baru lalu `pnpm db:dump-sql /path/baru.sql` untuk skema beserta konten. Dump konten dengan media terunggah perlu dipasangkan dengan byte unggahan dari snapshot yang sama. Gunakan backup operator atau ZIP pemulihan CMS untuk situs yang sudah berisi media.

## 2. Deploy source ZIP

Di hPanel pilih **Websites → Create site → Web App → Upload files**. Unggah `teater-gabung-hostinger-mysql.zip`. Pakai konfigurasi berikut dengan preset Next.js. [Dokumentasi konfigurasi Web App](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

| Kolom | Nilai |
|---|---|
| Preset framework | Next.js |
| Runtime dan versi | Node.js 24.x |
| Root directory | `./` |
| Package manager | pnpm |
| Build command | `pnpm run build` |
| Output directory | `.next` |
| Entry file | Otomatis, biarkan kosong |

Preset Next.js menerima direktori build `.next`. Server Node hasil build berada di subfolder `.next/standalone/server.js` dan skrip build menyalin aset serta worker ke sana. Jika log menunjukkan build sukses lalu `Next.js build produced no standalone server or static output` dengan output directory `.next/standalone`, redeploy dengan output directory `.next`. ZIP source yang sama dapat digunakan kembali. Hostinger memasok port runtime.

Tambahkan environment variables di pengaturan Web App. Simpan password DB hanya pada pengaturan privat hPanel.

```dotenv
SITE_URL=https://DOMAIN-HOSTINGER-ANDA
ALLOW_HTTP_LOCAL=false
TRUST_PROXY=none
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=u123456789_teatergabung
DB_USER=u123456789_teateradmin
DB_PASSWORD=ISI_PASSWORD_USER_DATABASE
DB_SSL=false
DATA_DIR=/home/u123456789/teater-gabung-data
```

Ganti domain dengan origin HTTPS yang akan dipakai CMS, tanpa slash akhir. `TRUST_PROXY=none` mengabaikan header IP klien dan memakai satu bucket IP login bersama. Gunakan satu hostname kanonis untuk CMS dan alihkan alias domain ke hostname tersebut. [Konfigurasi koneksi MySQL Hostinger](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)

Buat direktori `DATA_DIR` absolut yang dapat ditulis user hosting dan berada di luar `hbuilds` serta `public_html`. `./data` mengikuti direktori rilis dan dapat membuat media lama mengembalikan 404 setelah redeploy. `HOST_PORT` dan `APP_IMAGE` khusus Docker Compose.

Setelah deploy, buka `/api/health`. HTTP 200 dengan `{"ok":true}` menunjukkan aplikasi bisa membaca skema dan pengaturan website. Jika 503, periksa nama database/user, password, dan hasil impor SQL. Sesudah mengubah environment, gunakan Restart di hPanel.

Untuk membuat ZIP source berikutnya dari root proyek, jalankan `python3 scripts/package-source.py ~/Downloads/teater-gabung-hostinger-mysql.zip` dengan nama tujuan yang masih tersedia.

## 3. Buat akun CMS

Di Mac, dari root source dengan dependensi terpasang, buat SQL akun melalui terminal interaktif.

```sh
pnpm admin:sql ~/Downloads/teater-gabung-admin-private.sql
```

Isi email dan password baru. Impor file tersebut melalui **phpMyAdmin → pilih database yang sama → Import**. File berisi hash password. Simpan privat dan hapus salinan temporer setelah impor. Login dari `https://DOMAIN-HOSTINGER-ANDA/admin`. Dengan akses SSH dan environment DB terpasang, CLI standalone `node dist/cli.mjs admin-create` dan `node dist/cli.mjs admin-reset` bisa dijalankan dari direktori runtime.

## 4. Pulihkan konten dan media lama

Bila sudah memiliki dump dari cadangan website, pilih dump tersebut saat mengimpor ke database kosong pada langkah 1. Ekstrak ZIP media ke `DATA_DIR` sehingga tiap file ada pada `DATA_DIR/uploads/<key>`. Buat admin pada database itu seperti langkah 3. Pilih satu dump sesuai data yang ingin dipasang.

Buka **Cadangkan & pulihkan** pada CMS baru dan unggah ZIP cadangan website asli. Tinjau jumlah karya, prestasi, dan media sebelum menerapkan. Akun pada database target tetap dapat dipakai. Untuk upload besar yang melampaui batas proxy/120 detik, gunakan SSH untuk mengunggah file, jalankan importer JSON/media ke database baru, lalu alihkan konfigurasi Web App ke database dan direktori media yang sudah diperiksa. [Batas runtime Hostinger](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/)

CMS membuat cadangan pengaman sebelum menerapkan pemulihan. Jika media terdaftar di database tetapi filenya hilang dari `DATA_DIR/uploads/`, pemulihan berhenti pada tahap ini. Cocokkan `DATA_DIR` dan file yang terdaftar, atau siapkan database target baru dengan konten contoh sebelum memulihkan ZIP.

Untuk impor dari ZIP yang diekstrak dengan metode CLI, gunakan direktori yang berisi `content.json` dan `media/`. Jalankan migrasi pada DB baru tanpa seed, lalu dari runtime jalankan `node dist/cli.mjs import /jalur/content.json /jalur/media --dry-run`. Jalankan lagi tanpa `--dry-run` jika valid. Apabila ekspor lama memakai URL media absolut, gunakan pemulihan ZIP CMS yang menormalisasi URL sesuai manifest.

Untuk update berikutnya, buat cadangan SQL + media sebelum migrasi, jalankan CLI `node dist/cli.mjs migrate` dari paket rilis baru dengan environment target, lalu redeploy source. Rollback versi aplikasi tidak membatalkan migrasi database. Tes kembali `/api/health`, login, unduhan dan unggahan setelah pemindahan.

Status verifikasi runtime ada di [Testing](TESTING.md).
