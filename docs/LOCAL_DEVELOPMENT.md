# Menjalankan aplikasi Local di komputer

Panduan ini menyiapkan seluruh aplikasi untuk development lokal:

| Aplikasi | URL | Kegunaan |
|---|---|---|
| Local FE | `http://localhost:3000` | Antarmuka kasir |
| Local BE | `http://localhost:4000` | Billing, autentikasi kasir, hardware, dan sinkronisasi |
| Cloud FE | `http://localhost:3030` | Administrasi dan konfigurasi katalog |
| Cloud BE | `http://localhost:4040` | API admin, otorisasi, katalog, dan laporan |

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

Clone repository, lalu jalankan dari root:

```bash
npm run install:all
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
mkdir -p ~/.config/168-billing-dev
chmod 700 ~/.config/168-billing-dev
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 \
  -out ~/.config/168-billing-dev/cloud-private.pem
openssl pkey -in ~/.config/168-billing-dev/cloud-private.pem -pubout \
  -out ~/.config/168-billing-dev/cloud-public.pem
chmod 600 ~/.config/168-billing-dev/cloud-private.pem \
  ~/.config/168-billing-dev/cloud-public.pem
```

Isi environment Cloud dengan private key yang di-encode Base64, dan Local
dengan pasangan public key. Perintah berikut menampilkan encoded key ke
terminal untuk disalin ke environment lokal; jangan bagikan atau simpan
private key di luar komputer ini:

```bash
base64 < ~/.config/168-billing-dev/cloud-private.pem | tr -d '\n'; echo
base64 < ~/.config/168-billing-dev/cloud-public.pem | tr -d '\n'; echo
```

Buat tiga secret acak yang berbeda. Gunakan hasil pertama sebagai `JWT_SECRET`
Cloud, hasil kedua sebagai `LOCAL_JWT_SECRET`, dan hasil ketiga sebagai
`LOCAL_CLOUD_SHARED_SECRET` **di kedua backend**:

```bash
openssl rand -base64 48
openssl rand -base64 48
openssl rand -base64 48
```

Jangan masukkan nilai secret ke command line, log, issue, atau chat.
`LOCAL_CLOUD_SHARED_SECRET` harus sama persis di Cloud dan Local; secret sesi
Cloud dan Local harus berbeda.

## 4. Konfigurasikan environment

Salin contoh ke file lokal yang diabaikan Git:

```bash
cp local-be/.env.example local-be/.env
cp cloud-be/.env.example cloud-be/.env
cp local-fe/.env.example local-fe/.env.local
cp cloud-fe/.env.example cloud-fe/.env.local
chmod 600 local-be/.env cloud-be/.env \
  local-fe/.env.local cloud-fe/.env.local
```

Edit `local-be/.env`:

```dotenv
NODE_ENV=development
DISABLE_HARDWARE=true
SERVER_HOST=127.0.0.1
SERVER_PORT=4000
LOCAL_FE_ORIGIN=http://localhost:3000
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=api_relay_auth
PGUSER=api_relay_app
PGPASSWORD=<password role PostgreSQL lokal>
LOCAL_JWT_SECRET=<secret Local yang dibuat di atas>
LOCAL_CLOUD_SHARED_SECRET=<secret bersama yang sama persis dengan Cloud>
CLOUD_API_URL=http://localhost:4040
CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64=<Base64 public key>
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
LOCAL_CLOUD_SHARED_SECRET=<secret bersama yang sama persis dengan Local>
CLOUD_BOOTSTRAP_ADMIN_EMAIL=admin@local.test
CLOUD_BOOTSTRAP_ADMIN_PASSWORD=<password admin development, 6-128 karakter>
```

Pastikan nilai `CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64` di Local berasal dari
pasangan `CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64` di Cloud. Lengkapi environment
tambahan pada `.env.example` bila dibutuhkan, misalnya `RELAY_COUNT` atau
`BUSINESS_TIMEZONE`.

Pastikan frontend menggunakan API development, bukan URL staging:

- `local-fe/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:4000/api` dan
  `NEXT_PUBLIC_SOCKET_VIP2_URL=http://localhost:4000`.
- `cloud-fe/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:4040`.

## 5. Terapkan migrasi dan bootstrap admin Cloud

Jalankan validasi dan migrasi secara terpisah dari startup aplikasi:

```bash
cd cloud-be
npm run prisma:validate
npm run migrate:dev
cd ../local-be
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

## 6. Jalankan keempat aplikasi

Dari root repository:

```bash
npm run dev
```

Script menjalankan empat aplikasi bersama-sama. `DISABLE_HARDWARE=true` hanya
menonaktifkan inisialisasi perangkat Local dalam mode development; aplikasi
kasir tetap dapat dijalankan untuk pengujian UI dan alur yang tidak memerlukan
perangkat. Tekan `Ctrl+C` untuk menghentikan proses.

Untuk menjalankan layanan satu per satu, gunakan terminal terpisah:

```bash
npm run dev:local-be
npm run dev:local-fe
npm run dev:cloud-be
npm run dev:frontend
```

Log backend menunjukkan percobaan sinkronisasi Cloud. Di awal, Local mungkin
perlu beberapa detik untuk mengambil konfigurasi dan otorisasi. Setelah login
admin di `http://localhost:3030`, buat akun employee melalui menu Users; akun
tersebut akan tersinkron ke Local untuk login di `http://localhost:3000`.

Untuk menguji penjualan produk, buat kategori dan produk dari Cloud admin.
Local mengambil katalog dan perubahan stok melalui worker sinkronisasi; tunggu
siklus sync sebelum memeriksa produk di halaman kasir.

## 7. Verifikasi dan troubleshooting

- Cloud FE: `http://localhost:3030`.
- Local FE: `http://localhost:3000`.
- API yang memerlukan login dapat merespons `401` tanpa cookie sesi; ini
  menandakan endpoint terlindungi, bukan pemeriksaan health.
- `Prisma requires PGHOST...`: `.env` backend tidak ditemukan atau variabel
  database belum terisi.
- `Development migrations must target...`: pastikan Cloud memakai
  `api_relay_cloud_test`, Local memakai `api_relay_auth`, dan `NODE_ENV` adalah
  `development`.
- `LOCAL_CLOUD_SHARED_SECRET` tidak cocok atau kurang dari 32 byte:
  samakan nilainya di kedua backend.
- Error tanda tangan / `CLOUD_ASSERTION_INVALID`: pasang public key yang
  berpasangan dengan private key Cloud.
- Tidak ada employee untuk login Local: buat akun employee melalui Cloud admin
  dan pastikan Local dapat menghubungi Cloud API development.
- Port bentrok: periksa proses yang menggunakan port `3000`, `3030`, `4000`,
  atau `4040`; jangan menghentikan proses yang bukan bagian aplikasi ini tanpa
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
