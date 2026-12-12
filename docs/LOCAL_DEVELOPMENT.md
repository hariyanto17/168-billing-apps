# Menjalankan aplikasi Local di komputer

Panduan ini menyiapkan aplikasi Local terpadu dan layanan Cloud untuk
development lokal:

| Aplikasi | URL | Kegunaan |
|---|---|---|
| Local FE (Vite) | `http://127.0.0.1:5173` | Antarmuka kasir development |
| Local BE | `http://127.0.0.1:4000` | API, billing, hardware, dan sinkronisasi |
| Cloud FE | `http://localhost:3030` | Administrasi dan konfigurasi katalog |
| Cloud BE | `http://localhost:4040` | API admin, otorisasi, katalog, dan laporan |

Build production Local menyajikan FE dan BE melalui satu port (`4000`).
Local tetap menyimpan transaksi di database lokal. Cloud diperlukan untuk
menyiapkan akun admin, otorisasi karyawan, konfigurasi, dan katalog produk.
Gunakan database Development lokal; jangan arahkan konfigurasi development ke
database staging atau production.

## 1. Prasyarat

- Node.js 22 dan npm.
- PostgreSQL yang berjalan di komputer ini pada `127.0.0.1:5432`.
- Git dan OpenSSL.
- Terminal Bash pada Linux/macOS. Langkah instalasi hardware USB bergantung
  pada sistem operasi dan perangkat yang dipakai.

Clone repository, lalu instal dependency untuk aplikasi yang dijalankan:

```bash
npm --prefix local install
npm --prefix cloud-be install
npm --prefix cloud-fe install
```

Jika native dependency gagal dibangun, pastikan toolchain C/C++ dan header
PostgreSQL tersedia, lalu ulangi instalasi.

## 2. Siapkan database Development

Development memakai database terpisah:

- Local: `api_relay_auth`, shadow database `api_relay_auth_shadow`.
- Cloud: `api_relay_cloud_test`, shadow database
  `api_relay_cloud_test_shadow`.
- Keduanya menggunakan role lokal `api_relay_app` secara default.

Jika role/database belum ada, contoh provisioning pada PostgreSQL lokal:

```bash
sudo -u postgres createuser --login --pwprompt api_relay_app
sudo -u postgres createdb --owner=api_relay_app api_relay_auth
sudo -u postgres createdb --owner=api_relay_app api_relay_auth_shadow
sudo -u postgres createdb --owner=api_relay_app api_relay_cloud_test
sudo -u postgres createdb --owner=api_relay_app api_relay_cloud_test_shadow
```

Perintah `createuser --pwprompt` akan meminta password secara interaktif.
Jika database atau role sudah ada, jangan hapus atau buat ulang; gunakan yang
sudah disiapkan. Pastikan role dapat membuat/mengubah schema dan menggunakan
shadow database untuk `prisma migrate dev`.

## 3. Buat key dan secret development

Semua secret di bawah hanya untuk komputer development ini. Jangan memakai
ulang secret staging/production atau memasukkan nilainya ke Git.

Buat RSA key pair untuk tanda tangan Cloud. Simpan file sementara dengan
permission terbatas:

```bash
mkdir -p ~/.config/alvaro-billing-dev
chmod 700 ~/.config/alvaro-billing-dev
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 \
  -out ~/.config/alvaro-billing-dev/cloud-private.pem
openssl pkey -in ~/.config/alvaro-billing-dev/cloud-private.pem -pubout \
  -out ~/.config/alvaro-billing-dev/cloud-public.pem
chmod 600 ~/.config/alvaro-billing-dev/cloud-private.pem \
  ~/.config/alvaro-billing-dev/cloud-public.pem
```

Isi environment Cloud dengan private key yang di-encode Base64, dan Local
dengan pasangan public key. Perintah berikut menampilkan encoded key ke
terminal untuk disalin ke environment lokal; jangan bagikan atau simpan
private key di luar komputer ini:

```bash
base64 < ~/.config/alvaro-billing-dev/cloud-private.pem | tr -d '\n'; echo
base64 < ~/.config/alvaro-billing-dev/cloud-public.pem | tr -d '\n'; echo
```

Buat dua secret acak yang berbeda. Gunakan hasil pertama sebagai `JWT_SECRET`
Cloud dan hasil kedua sebagai `LOCAL_JWT_SECRET`:

```bash
openssl rand -base64 48
openssl rand -base64 48
```

Jangan masukkan nilai secret ke command line, log, issue, atau chat. Secret
sesi Cloud dan Local harus berbeda. Local-to-Cloud memakai enrollment satu
kali, bukan shared secret.

## 4. Konfigurasikan environment

Salin contoh ke file lokal yang diabaikan Git:

```bash
cp local/.env.example local/.env
cp cloud-be/.env.example cloud-be/.env
cp cloud-fe/.env.example cloud-fe/.env.local
chmod 600 local/.env cloud-be/.env cloud-fe/.env.local
```

Edit `local/.env`:

```dotenv
NODE_ENV=development
DISABLE_HARDWARE=true
SERVER_HOST=127.0.0.1
SERVER_PORT=4000
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=api_relay_auth
PGUSER=api_relay_app
PGPASSWORD=<password role PostgreSQL lokal>
LOCAL_JWT_SECRET=<secret Local yang dibuat di atas>
CLOUD_API_URL=http://localhost:4040
CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64=<Base64 public key>
LOCAL_DEVICE_PROVISIONING_SECRET=<same protected 32+ byte secret in Local and Cloud BE>
```

Edit `cloud-be/.env`. **Jangan pertahankan nilai staging dari contoh**:

```dotenv
NODE_ENV=development
SERVER_HOST=127.0.0.1
SERVER_PORT=4040
CLOUD_FE_ORIGIN=http://localhost:3030
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=api_relay_cloud_test
PGUSER=api_relay_app
PGPASSWORD=<password role PostgreSQL lokal>
JWT_SECRET=<secret Cloud yang berbeda dari LOCAL_JWT_SECRET>
CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64=<Base64 private key>
LOCAL_DEVICE_PROVISIONING_SECRET=<same protected 32+ byte secret in Local and Cloud BE>
CLOUD_BOOTSTRAP_ADMIN_EMAIL=admin@local.test
CLOUD_BOOTSTRAP_ADMIN_PASSWORD=<password admin development, 6-128 karakter>
```

Pastikan nilai `CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64` di Local berasal dari
pasangan `CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64` di Cloud. Lengkapi environment
tambahan pada `.env.example` bila dibutuhkan, misalnya `RELAY_COUNT` atau
`BUSINESS_TIMEZONE`.

Dengan `LOCAL_DEVICE_PROVISIONING_SECRET` yang sama pada kedua backend, Local
mendaftarkan kunci perangkat otomatis saat Cloud tersedia. Tanpa secret itu,
administrator Cloud tetap dapat menerbitkan kode enrollment sekali pakai dari
Manajemen Pengguna. Setelah terdaftar, Local memakai kunci perangkat untuk
aktivasi akun dan sinkronisasi. `CLOUD_API_URL` pada Local harus menunjuk ke
Cloud API development, bukan URL staging.

## 5. Terapkan migrasi dan bootstrap admin Cloud

Jalankan validasi dan migrasi secara terpisah dari startup aplikasi:

```bash
cd cloud-be
npm run prisma:validate
npm run migrate:dev
cd ../local
npm run prisma:validate
npm run migrate:dev
cd ..
```

`prisma migrate dev` dibatasi ke database Development lokal yang disebutkan di
atas. Periksa file `.env` dan target database sebelum menjalankannya. Jangan
gunakan `migrate reset`, `db push`, `migrate deploy`, atau `bootstrap:staging`
untuk setup komputer development.

Buat admin Cloud Development satu kali:

```bash
cd cloud-be
npm run bootstrap:installation
cd ..
```

Script mengambil email/password dari `cloud-be/.env`, membuat admin bila belum
ada, dan menerbitkan konfigurasi meja awal. Jangan jalankan ulang untuk
mereset password atau menghapus data.

## 6. Jalankan aplikasi

Jalankan Local terpadu:

```bash
npm --prefix local run dev
```

`DISABLE_HARDWARE=true` menonaktifkan inisialisasi perangkat Local dalam mode
development. Untuk Cloud, jalankan backend dan frontend pada terminal terpisah:

```bash
npm --prefix cloud-be run dev
npm --prefix cloud-fe run dev
```

Local FE development berjalan di `http://127.0.0.1:5173`; Cloud FE berjalan
di `http://localhost:3030`. Login admin Cloud dan buat akun employee melalui
menu Users. Akun tersinkron ke Local setelah perangkat dienroll.

Untuk menguji penjualan produk, buat kategori dan produk dari Cloud admin.
Local mengambil katalog dan perubahan stok melalui worker sinkronisasi; tunggu
siklus sync sebelum memeriksa produk di halaman kasir.

## 7. Verifikasi dan troubleshooting

- Cloud FE: `http://localhost:3030`.
- Local FE: `http://127.0.0.1:5173`.
- API yang memerlukan login dapat merespons `401` tanpa cookie sesi; ini
  menandakan endpoint terlindungi, bukan pemeriksaan health.
- `Prisma requires PGHOST...`: `.env` backend tidak ditemukan atau variabel
  database belum terisi.
- `Development migrations must target...`: pastikan Cloud memakai
  `api_relay_cloud_test`, Local memakai `api_relay_auth`, dan `NODE_ENV` adalah
  `development`.
- `DEVICE_AUTH_REQUIRED` atau `DEVICE_REVOKED`: terbitkan kode enrollment baru
  dari Cloud dan daftarkan ulang perangkat Local yang dimaksud.
- Error tanda tangan / `CLOUD_ASSERTION_INVALID`: pasang public key yang
  berpasangan dengan private key Cloud.
- Tidak ada employee untuk login Local: buat akun employee melalui Cloud admin
  dan pastikan Local dapat menghubungi Cloud API development.
- Port bentrok: periksa proses yang menggunakan port `3030`, `4000`, `4040`,
  atau `5173`; jangan menghentikan proses yang bukan bagian aplikasi ini tanpa
  memeriksa pemiliknya.

Untuk operasi database, autentikasi, dan troubleshooting tambahan, lihat
[panduan database](./deployment/DATABASE.md),
[environment](./deployment/ENVIRONMENT.md), dan
[troubleshooting deployment](./deployment/TROUBLESHOOTING.md).

## Menjalankan tes

Tes database hanya boleh memakai database terisolasi, bukan database Development
runtime atau staging. Gunakan `api_relay_local_auth_test` untuk Local dan
`api_relay_cloud_auth_test` untuk Cloud; baca bagian database testing di
README backend masing-masing sebelum menjalankan integration tests.
