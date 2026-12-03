# Backend Configuration Guide

## PostgreSQL Billing Persistence

The local backend applies versioned SQL migrations during startup. Build from
`local-be/` so the migration files are copied beside the compiled backend:

```bash
npm run build
npm start
```

On the first startup after this migration, the backend imports the existing
`data/relay-state.json` into PostgreSQL once and keeps the file unchanged.
Active relay sessions, completed transactions, and payments are then stored in
PostgreSQL. The focused persistence test uses the configured local database:

```bash
npm test
```

## 1. Setup Port USB Persisten (Ubuntu/Linux)

Agar port USB mikrokontroler tidak berubah-ubah (misalnya dari `ttyUSB0` ke `ttyUSB1`) setelah restart, kita perlu membuat aturan **udev** untuk memberikan nama tetap (alias), misalnya `/dev/ttyRelay`.

### Langkah-langkah:

1.  **Identifikasi Device**
    Pastikan alat tercolok. Cek ID Vendor dan Product:
    ```bash
    udevadm info -a -n /dev/ttyUSB0 | grep -E "idVendor|idProduct"
    ```
    *Untuk chip CH340 (umum dipakai), biasanya:*
    *   `idVendor`: `1a86`
    *   `idProduct`: `7523`

2.  **Buat File Rules**
    Buka terminal dan buat file konfigurasi baru:
    ```bash
    sudo nano /etc/udev/rules.d/99-usb-serial.rules
    ```

3.  **Isi Konfigurasi**
    Salin dan tempel baris berikut ke dalam file tersebut (pastikan satu baris):
    ```text
    SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", ATTRS{idProduct}=="7523", SYMLINK+="ttyRelay", MODE="0666"
    ```
    *(Tekan `Ctrl+O` lalu `Enter` untuk save, `Ctrl+X` untuk exit)*

4.  **Terapkan Perubahan**
    Reload aturan tanpa restart komputer:
    ```bash
    sudo udevadm control --reload-rules && sudo udevadm trigger
    ```

5.  **Verifikasi**
    Cek apakah alias berhasil dibuat:
    ```bash
    ls -l /dev/ttyRelay
    ```
    *Output harus menunjukkan panah ke port asli, misal: `/dev/ttyRelay -> ttyUSB0`*

---

## 2. Setup Firebase Service Account

File `serviceAccountKey.json` diperlukan agar backend memiliki akses admin penuh ke Firebase (Firestore, Auth, dll).

### Cara Download:

1.  Buka Firebase Console.
2.  Pilih project Anda.
3.  Klik icon **Gear (Roda Gigi)** di menu kiri atas (sebelah "Project Overview") > pilih **Project settings**.
4.  Pilih tab **Service accounts**.
5.  Di bagian bawah, klik tombol biru **Generate new private key**.
6.  Konfirmasi dengan klik **Generate key**.
7.  File `.json` akan terdownload. **Rename** file tersebut menjadi `serviceAccountKey.json`.
8.  Pindahkan file tersebut ke root folder `backend/` (sejajar dengan `package.json`).

> **PENTING:** Jangan pernah meng-upload file `serviceAccountKey.json` ke GitHub/GitLab publik karena berisi kunci rahasia akses database Anda.