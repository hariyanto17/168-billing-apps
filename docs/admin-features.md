# Fitur Admin, Konfigurasi, dan UI

Dokumen ini mencatat perubahan pada halaman admin Cloud, laporan, sinkronisasi
konfigurasi meja, tema antarmuka, dan komponen pemilih tanggal.

## Konfigurasi meja

- Halaman `/admin/table` hanya menampilkan daftar meja dan tidak ditautkan
  dari sidebar. Pembuatan, perubahan, dan penghapusan meja tidak tersedia
  melalui UI.
- Jumlah relay dan batas jumlah meja menggunakan satu konfigurasi
  `RELAY_COUNT` pada Cloud dan Local. Nilai default saat ini 16; nilai selain
  bilangan bulat positif membuat server gagal memulai.
- Seeder membuat meja bernomor berurutan mulai dari 1 sebanyak nilai
  `RELAY_COUNT`. Bootstrap instalasi menjalankan seeder otomatis; tidak
  diperlukan perintah seed meja terpisah.
- Seeder idempotent: ID dibuat deterministik per instalasi dan nomor meja, jadi
  pengulangan tidak menerbitkan rilis baru jika daftar sudah cocok.
- Data meja disimpan bersama konfigurasi rilis yang ditandatangani, di kolom
  JSONB `configuration_releases.payload`. Tabel `configuration_state`
  menunjuk rilis terbaru instalasi. Ini bukan tabel
  database terpisah untuk setiap meja.
- Menjalankan seeder pada instalasi yang sudah ada menerbitkan rilis konfigurasi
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
- Halaman `/admin/pricingTier` menetapkan tarif default instalasi dan dapat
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
- Ringkasan bulanan selalu menampilkan lima nilai: Meja Tunai, Meja Transfer,
  Produk Tunai, Produk Transfer, dan total keseluruhan.
- Laporan keuangan menggabungkan lokasi `ps` sebagai **Produk** dan lokasi
  lainnya sebagai **Meja**.
- Pemasukan hanya menghitung pembayaran **Tunai** dan **Transfer**; kategori
  pembayaran lain tidak ditambahkan ke total tersebut.
- Halaman analisis menampilkan kategori **Meja** dan **Produk**, serta satu
  grafik **Meja Paling Laris**. Data transaksi tetap menjadi sumber grafik.
- Cloud sales report menyertakan lokasi transaksi agar frontend dapat
  mengelompokkan pemasukan dan analisis dengan benar.

## Katalog dan penjualan produk

- Admin Cloud mengelola kategori, harga, ketersediaan, dan stok produk.
  Stok awal dan setiap penyesuaian stok dicatat sebagai pergerakan persediaan;
  setiap perubahan harga menyimpan nilai lama/baru, waktu, alasan, dan akun
  admin yang mengubahnya.
- Local menyinkronkan katalog dan pergerakan stok dari Cloud. Kasir mencatat
  penjualan terpisah dari transaksi sewa meja, dengan snapshot nama/harga,
  jumlah, total, kasir, dan pembayaran Tunai/Transfer.
- Penjualan produk tetap dapat dilakukan ketika Cloud offline. Local menolak
  penjualan yang melebihi stok lokal, menyimpan transaksi dan pergerakan stok
  secara atomik, lalu memasukkan event ke outbox untuk dikirim saat koneksi
  pulih.
- Laporan Cloud dan Local menggabungkan hasil penjualan produk ke pemasukan
  Produk Tunai/Transfer tanpa mengubah transaksi sewa meja. Riwayat dan detail
  transaksi produk menampilkan item yang dijual, bukan meja.
- Jika stok Cloud disesuaikan ketika Local offline, penjualan Local yang belum
  tersinkron dapat menyebabkan saldo stok hasil rekonsiliasi berbeda atau
  negatif. Periksa riwayat stok dan lakukan penyesuaian setelah koneksi pulih.

## Instalasi dan navigasi admin

- Cloud mengelola satu instalasi; konfigurasi dan laporan tidak memerlukan
  pemilihan organisasi atau cabang.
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

- `cloud-be/.env.example` dan `local-be/.env.example` menggunakan
  `RELAY_COUNT=16`.
- `cloud-fe/.env.example` saat ini memilih origin API staging
  `https://alvaro-api.planetsinemaid.com`. Untuk pengembangan lokal, gunakan
  origin Cloud BE lokal `http://localhost:4040`. Host staging bukan endpoint
  produksi.
- Frontend diverifikasi dengan `tsc --noEmit`, `npm run build`, dan pemeriksaan
  Prettier pada file pemilih tanggal.
