# TM Tracker — PLN UP3 Magelang

Aplikasi web mobile (PWA) untuk pendataan lokasi, navigasi rute, dan pencatatan riwayat kunjungan **Pelanggan Tegangan Menengah (TM)** area **PLN UP3 Magelang** berbasis **Leaflet.js** + **Google Sheets via SteinHQ** (di-hosting di **Vercel** tanpa Google Cloud Console dan tanpa Apps Script).

---

## Fitur Utama

- **Peta Interaktif Mobile-First (Leaflet.js 1.9.4)**
  - **Marker Clustering** (`Leaflet.markercluster`) agar titik pelanggan tetap rapi & ringan.
  - **Rotasi Peta & Kompas** (`leaflet-rotate`) dengan gestur 2 jari di HP, tombol kompas, dan reset Utara.
  - **Rute Navigasi Langsung di Peta** (`leaflet-routing-machine` + OSRM) dari GPS petugas (atau fallback Kantor PLN UP3 Magelang) + tombol buka Google Maps.
  - **Ganti Layer Peta Jalan / Satelit** untuk memastikan titik gedung/pabrik/gardu akurat.
- **Penandaan Lokasi Pelanggan (Pin Picker + GPS)**
  - Deteksi pelanggan yang **Belum Ditandai** (koordinat kosong) pada tab **Pelanggan**.
  - Pilih koordinat lewat **GPS Saat Ini**, geser **Crosshair di Peta**, atau **Tempel koordinat / link Google Maps**.
- **Tambah, Edit & Hapus Data Pelanggan (Live Google Sheets)**
  - Terhubung real-time ke tab `Data Pelanggan` via SteinHQ API.
  - Otomatis menormalkan koordinat lama yang sempat terformat pemisah ribuan Indonesia (`-7.468.893...` → `-7.4688938`), serta menulis koordinat baru dengan format aman untuk locale Indonesia.
- **Pencatatan & Riwayat Kunjungan**
  - Terhubung real-time ke tab `Riwayat Kunjungan` (sudah dibuat otomatis di Spreadsheet).
  - Mencatat tanggal/waktu, petugas, keperluan, status tindak lanjut, catatan, dan foto dokumentasi (kamera HP dikompres otomatis atau tautan Drive).
  - Otomatis memperbarui `Kunjungan Terakhir` dan `Total Kunjungan` pada `Data Pelanggan`.
- **Kontak Cepat & Export**
  - Tombol 1-ketuk **Telepon** & **WhatsApp** PIC pelanggan, salin IDPEL, serta export CSV backup.

---

## Cara Deploy ke Vercel (Tanpa Google Cloud & Tanpa Apps Script)

Endpoint SteinHQ Anda (`https://api.steinhq.com/v1/storages/6b2243a692b1163e9771556e`) dan tab `Riwayat Kunjungan` di Google Sheets **sudah terkonfigurasi dan siap pakai**.

1. Push folder proyek ini ke repository **GitHub** Anda.
2. Buka [Vercel](https://vercel.com/) → **Add New Project** → pilih repository GitHub tersebut → klik **Deploy**.
3. *(Opsional)* Jika suatu saat mengganti storage SteinHQ, cukup tambahkan Environment Variable `STEIN_API_URL` di Vercel (tanpa mengubah kode).
4. Buka URL Vercel Anda di HP (Chrome Android / Safari iOS), lalu pilih **Add to Home Screen / Tambahkan ke Layar Utama** agar tampil seperti aplikasi native.
5. Buka tab **Pengaturan** → klik **Normalisasi Koordinat Sheet** satu kali untuk merapikan 3 baris koordinat awal di Spreadsheet.

---

## Uji Coba Langsung di Laptop Sekarang

Jalankan di terminal pada folder proyek:

```powershell
python -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser (aktifkan mode mobile di DevTools). Aplikasi akan **langsung terhubung live ke Google Sheets Anda via SteinHQ**!
