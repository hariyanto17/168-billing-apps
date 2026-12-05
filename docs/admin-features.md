# Fitur Admin, Konfigurasi, dan UI

Dokumen ini mencatat perubahan pada halaman admin Cloud, laporan, sinkronisasi
konfigurasi meja, tema antarmuka, dan komponen pemilih tanggal.

## Konfigurasi meja

- Halaman `/admin/table` hanya menampilkan daftar meja dan tidak ditautkan
  dari sidebar. Pembuatan, perubahan, dan penghapusan meja tidak tersedia
  melalui UI.
- Batas jumlah meja berasal dari `MAX_TABLE_COUNT` pada Cloud BE. Nilai
  default adalah 16; nilai selain bilangan bulat positif membuat server gagal
  memulai agar konfigurasi yang tidak valid tidak diterima.
- Seeder membuat meja bernomor berurutan mulai dari 1 sebanyak nilai
  `MAX_TABLE_COUNT`. Bootstrap organisasi menjalankan seeder otomatis; untuk
  cabang yang sudah ada, jalankan `npm run seed:tables` dari `cloud-be/`
  dengan target database staging yang dikonfirmasi dan ID organisasi, cabang,
  serta admin bootstrap yang eksplisit.
- Seeder idempotent: ID dibuat deterministik per cabang dan nomor meja, jadi
  pengulangan tidak menerbitkan rilis baru jika daftar sudah cocok.
- Data meja disimpan bersama konfigurasi rilis yang ditandatangani, di kolom
  JSONB `configuration_releases.payload`. Tabel
  `branch_configuration_state` menunjuk rilis terbaru cabang. Ini bukan tabel
  database terpisah untuk setiap meja.
- Menjalankan seeder pada cabang yang sudah ada menerbitkan rilis konfigurasi
  baru yang mengganti ID daftar meja aktif. Rilis lama dan transaksi historis
  tidak dihapus, tetapi referensi lama pada reservasi tidak otomatis dipetakan
  ke ID baru. Harga dan promo pada rilis terbaru tetap dipertahankan.
- Cloud BE memvalidasi ID unik, nama yang tidak kosong, nomor berurutan, dan
  batas jumlah meja. Rilis lama yang belum mempunyai daftar meja tetap
  didukung.
- Local BE menggunakan daftar meja dari konfigurasi yang tersinkronisasi.
  Jika rilis lama belum menyertakan daftar itu, Local BE tetap menyediakan
  fallback meja relay yang sudah ada.
- Endpoint `GET /configuration/table-limit` memberikan batas meja kepada
  frontend admin. Endpoint konfigurasi rilis yang sudah ada menerbitkan dan
  memuat daftar meja bersama konfigurasi harga dan promo.
- Halaman `/admin/pricingTier` menetapkan tarif default cabang dan dapat
  memberi setiap meja tarif khusus dengan satu atau beberapa rentang waktu.
  Meja tanpa override mengikuti tarif default; contoh: Meja 1 dapat memakai
  Rp70.000/jam sementara meja lain mengikuti Rp50.000/jam.
- Konfigurasi tarif khusus memakai schema rilis versi 2 dan tetap tersimpan
  dalam payload JSONB bertanda tangan. Rilis versi 1 tetap didukung. Local BE
  harus diperbarui sebelum Cloud menerbitkan tarif khusus agar Local dapat
  memverifikasi dan menerapkan schema baru.
- Tarif yang dipilih saat sesi dimulai menjadi snapshot sesi tersebut; rilis
  harga baru hanya berlaku untuk sesi berikutnya dan tidak mengubah sesi aktif.

## Laporan keuangan dan analisis

- Menu **Open Bill** menggantikan istilah **Belum Bayar** pada Cloud dan Local.
  Halamannya tersedia di `/admin/open-bills` dan `/employee/open-bills`.
  Local BE menyediakan endpoint `/transactions/open-bills`; endpoint lama
  `/transactions/unpaid` serta halaman `/admin/unpaid` dan
  `/employee/unpaid` tetap menjadi alias kompatibilitas. Nilai status
  pembayaran tersimpan (`unpaid`/`partial`/`paid`) tidak diubah.
- Halaman pemasukan menyediakan pemilih bulan reusable. Bulan berjalan
  mencakup tanggal 1 sampai hari ini, sedangkan bulan yang telah berlalu
  mencakup satu bulan kalender penuh.
- Permintaan laporan hanya mengambil rentang bulan yang dipilih; ringkasan
  kategori dan daftar pemasukan harian mengikuti rentang tersebut.
- Ringkasan bulanan selalu menampilkan lima nilai: Meja Tunai, Meja QRIS,
  Produk Tunai, Produk QRIS, dan total keseluruhan.
- Laporan keuangan menggabungkan lokasi `ps` sebagai **Produk** dan lokasi
  lainnya sebagai **Meja**.
- Pemasukan hanya menghitung pembayaran **Tunai** dan **QRIS**; kategori
  pembayaran lain tidak ditambahkan ke total tersebut.
- Halaman analisis menampilkan kategori **Meja** dan **Produk**, serta satu
  grafik **Meja Paling Laris**. Data transaksi tetap menjadi sumber grafik.
- Cloud sales report menyertakan lokasi transaksi agar frontend dapat
  mengelompokkan pemasukan dan analisis dengan benar.

## Cabang dan navigasi admin

- Halaman admin yang memerlukan cabang memilih cabang pertama secara otomatis;
  pemanggilan API tetap menggunakan ID cabang tersebut.
- Dropdown cabang dan label nama/kode cabang yang statis disembunyikan.
- Tautan Reservation, Kontrak karyawan, dan Kotak saran dihapus dari sidebar.
  File halaman terkait tetap dipertahankan.

## Tema antarmuka

- Halaman admin dan autentikasi menggunakan palet navy, biru, dan cyan.
- Tema menyelaraskan latar, kartu, tabel, form, fokus input, sidebar, dan
  tombol. Tombol aksi menyesuaikan lebar konten dan tetap dibatasi pada lebar
  wadah di layar kecil.
- Layout admin menyediakan padding responsif dan area konten yang dapat
  digulir; halaman login dan pendaftaran menggunakan tema autentikasi yang sama.

## Komponen `DateTimePicker`

Komponen reusable berada di
`cloud-fe/src/components/ui/DateTimePicker.tsx`. Komponen menggunakan tema
aplikasi dan menyediakan:

- Mode `date`, `month`, `time`, dan `datetime`.
- Props terkontrol: `value` dan `onChange`, dengan opsi `label`, `placeholder`,
  `error`, `disabled`, `required`, `minDate`, `maxDate`, dan `className`.
- Format keluaran: `YYYY-MM-DD` untuk tanggal, `YYYY-MM` untuk bulan, `HH:mm`
  untuk waktu, dan `YYYY-MM-DDTHH:mm` untuk tanggal-waktu.
- Kalender, kontrol waktu, batas tanggal, tombol batal/pilih, serta penutupan
  melalui klik di luar popover atau tombol Escape.

Halaman kontrak karyawan menggunakan mode `date` dan mengubah hasil tanggal
menjadi objek `Date` sebelum memperbarui field formulir.

## Komponen `CurrencyInput`

Komponen input Rupiah reusable berada di
`cloud-fe/src/components/ui/CurrencyInput.tsx`. Nilai yang ditampilkan
menggunakan pemisah ribuan Indonesia dan prefix **Rp**, sedangkan `onChange`
mengembalikan angka tanpa format. Komponen mendukung label, placeholder,
validasi min/max, status error, dan class tambahan; halaman tarif memakai
komponen ini untuk harga per jam dan dapat menggunakannya kembali untuk harga
produk.

## Environment dan verifikasi

- `cloud-be/.env.example` mendokumentasikan `MAX_TABLE_COUNT=16`.
- `cloud-fe/.env.example` saat ini memilih origin API staging
  `https://alvaro-api.planetsinemaid.com`. Untuk pengembangan lokal, gunakan
  origin Cloud BE lokal `http://localhost:4040`. Host staging bukan endpoint
  produksi.
- Frontend diverifikasi dengan `tsc --noEmit`, `npm run build`, dan pemeriksaan
  Prettier pada file pemilih tanggal.
