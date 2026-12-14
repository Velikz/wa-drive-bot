# Panduan Pasang: Bot Foto Grup WhatsApp ke Google Drive

Bot ini memantau **satu** grup WhatsApp. Setiap ada foto masuk di grup itu, bot menyimpannya ke satu folder di Google Drive Anda. Foto dari grup lain dan chat pribadi tidak disentuh sama sekali.

Hasilnya di Drive kira-kira seperti ini:

```
Foto Grup WhatsApp/
├── 2026-12/
│   ├── 2026-12-12_08-15-03_Budi-Santoso_3EB0A1B2C3D4.jpg
│   └── 2026-12-12_09-02-41_Siti_struk-belanja.png
└── 2027-01/
    └── ...
```

Nama file berisi tanggal dan jam foto dikirim, nama pengirim, lalu kode pesan (atau nama file asli kalau foto dikirim sebagai dokumen). Keterangan foto (caption) dan nama pengirim juga disimpan di kolom "Deskripsi" file di Drive.

---

## Sebelum mulai: baca ini dulu

**Risiko nomor diblokir.** Bot ini masuk ke WhatsApp dengan cara tidak resmi (meniru WhatsApp Web). WhatsApp bisa memblokir nomor yang dipakai cara ini. Bot ini hanya membaca dan tidak pernah mengirim pesan, jadi risikonya kecil, tapi tetap ada. Karena itu:

- **Pakai nomor cadangan**, bukan nomor utama Anda. Masukkan nomor cadangan itu ke grup yang ingin dipantau.
- HP nomor cadangan cukup dinyalakan dan membuka WhatsApp **minimal sekali tiap 2 minggu**. Kalau HP tidak aktif sekitar 14 hari, WhatsApp akan memutus perangkat tertaut dan Anda perlu memindai QR lagi.

**Kabari anggota grup** bahwa foto di grup itu diarsipkan ke Google Drive. Ini soal kesopanan dan kepercayaan.

**Yang Anda butuhkan:**

1. Komputer yang menyala terus: PC/laptop Windows, mini PC Linux, Raspberry Pi, atau VPS. Bot hanya bekerja selama komputer ini menyala dan tersambung internet.
2. Nomor WhatsApp cadangan di sebuah HP.
3. Akun Google (Gmail) yang Drive-nya akan dipakai.
4. Sekitar 30 sampai 45 menit untuk pemasangan pertama.

---

## Langkah 1. Pasang Node.js

Bot ini ditulis dengan Node.js, butuh **versi 20 atau lebih baru**.

**Windows / Mac:**
1. Buka https://nodejs.org
2. Unduh versi **LTS**, lalu pasang seperti aplikasi biasa (klik Next sampai selesai).

**Linux (Ubuntu/Debian, Raspberry Pi OS):** cara paling mudah memakai nvm:
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# tutup terminal, buka lagi, lalu:
nvm install --lts
```

**Cek berhasil:** buka terminal (Windows: cari "Command Prompt" atau "PowerShell") lalu ketik:
```bash
node -v
```
Kalau muncul `v20...` atau angka lebih besar, berarti sudah siap.

---

## Langkah 2. Siapkan folder bot

1. Salin folder `wa-drive-bot` ke komputer tadi, misalnya ke `C:\wa-drive-bot` (Windows) atau `~/wa-drive-bot` (Linux).
2. Buka terminal **di dalam folder itu**:
   - Windows: buka folder di File Explorer, klik kolom alamat di atas, ketik `cmd`, tekan Enter.
   - Linux/Mac: `cd ~/wa-drive-bot`
3. Pasang bahan-bahannya (cukup sekali, butuh internet):
   ```bash
   npm install
   ```
4. (Opsional) Pastikan semuanya beres:
   ```bash
   npm test
   ```
   Hasil yang benar diakhiri `# fail 0`.

---

## Langkah 3. Buat "kunci" Google Drive (Google Cloud)

Bagian ini paling panjang, tapi cukup sekali. Tujuannya membuat izin agar bot boleh menaruh file di Drive Anda.

Bot hanya meminta izin **"drive.file"**: bot cuma bisa melihat dan mengubah file serta folder yang dibuatnya sendiri. Foto dan dokumen lain di Drive Anda tidak bisa dibaca bot.

### 3a. Buat proyek
1. Buka https://console.cloud.google.com dan masuk dengan akun Google yang Drive-nya akan dipakai.
2. Klik pilihan proyek di bagian atas, lalu **New Project / Proyek Baru**.
3. Beri nama, misalnya `wa-drive-bot`, lalu **Create**. Pastikan proyek baru itu yang terpilih di bagian atas.

### 3b. Aktifkan Google Drive API
1. Di kolom pencarian atas, ketik **Google Drive API**, lalu buka.
2. Klik **Enable / Aktifkan**.

### 3c. Atur layar izin (OAuth consent screen)
1. Di kolom pencarian, ketik **Google Auth Platform** (dulu bernama "OAuth consent screen") lalu buka.
2. Kalau diminta **Get started**, isi:
   - App name: `WA Drive Bot`
   - User support email: email Anda
   - Audience: **External**
   - Contact information: email Anda
   - Centang persetujuan kebijakan, lalu **Create**.
3. Buka menu **Audience**. Di bagian "Publishing status", klik **Publish app** lalu konfirmasi, sehingga statusnya menjadi **In production**.

   > **Penting:** kalau status dibiarkan "Testing", izin Drive otomatis kedaluwarsa setiap 7 hari dan bot berhenti mengunggah. Karena bot hanya memakai izin "drive.file", Google tidak meminta proses verifikasi untuk ini.

### 3d. Buat OAuth client dan unduh credentials.json
1. Buka menu **Clients**, lalu **Create client**.
2. Application type: **Desktop app**. Nama bebas, misalnya `bot`. Klik **Create**.
3. Klik **Download JSON** pada client yang baru dibuat.
4. Ganti nama file hasil unduhan menjadi **`credentials.json`** dan taruh di folder bot (sejajar dengan `package.json`).

> Jangan bagikan `credentials.json` dan `token.json` ke siapa pun.

---

## Langkah 4. Hubungkan bot ke Google Drive

Di terminal folder bot:
```bash
npm run auth-drive
```
1. Muncul sebuah alamat panjang. Buka alamat itu di browser **di komputer yang sama**.
2. Pilih akun Google Anda, lalu izinkan.
3. Kalau muncul peringatan **"Google belum memverifikasi aplikasi ini"**, itu wajar karena aplikasinya buatan Anda sendiri. Klik **Lanjutan / Advanced**, lalu **Buka WA Drive Bot**.
4. Halaman browser akan bilang "Berhasil!". Di terminal muncul `token.json tersimpan`.

**Kalau bot dipasang di server tanpa layar (VPS):** jalankan Langkah 2 sampai 4 di laptop Anda sendiri, lalu salin `credentials.json` dan `token.json` ke folder bot di server.

---

## Langkah 5. Tautkan WhatsApp dan cari ID grup

1. Pastikan nomor cadangan sudah menjadi anggota grup yang ingin dipantau.
2. Di terminal folder bot:
   ```bash
   npm run list-groups
   ```
3. Muncul **kode QR** di terminal. Di HP nomor cadangan, buka WhatsApp, lalu **Setelan / ⋮ > Perangkat tertaut > Tautkan perangkat**, dan pindai QR itu.
   - Kalau QR terlihat terpotong, perbesar jendela terminal atau perkecil hurufnya (Ctrl dan tombol minus).
4. Setelah tersambung, muncul daftar grup seperti ini:
   ```
     Laporan Lapangan
       groupId: 120363012345678901@g.us
   ```
5. Catat `groupId` grup yang Anda mau. Sesi login tersimpan di folder `data/wa-auth`, jadi Anda tidak perlu memindai QR lagi setiap kali bot dinyalakan.

---

## Langkah 6. Isi pengaturan (config.json)

1. Salin `config.example.json` menjadi `config.json`.
2. Buka `config.json` dengan Notepad (atau editor teks lain) dan isi `groupId`:
   ```json
   {
     "groupId": "120363012345678901@g.us",
     "groupName": "",
     "driveFolderName": "Foto Grup WhatsApp",
     "monthlySubfolders": true,
     "includeImageDocuments": true,
     "skipViewOnce": true,
     "skipDuplicateImages": true,
     "maxMessageAgeHours": 72,
     "maxUploadAttempts": 20
   }
   ```

Arti setiap pengaturan:

| Pengaturan | Arti |
|---|---|
| `groupId` | ID grup yang dipantau (disarankan). |
| `groupName` | Bisa dipakai sebagai ganti `groupId`, harus sama persis dengan nama grup. Kalau ada dua grup bernama sama, bot menolak jalan supaya tidak salah grup. |
| `driveFolderName` | Nama folder di Drive. Bot membuatnya sendiri di halaman utama "Drive Saya". Setelah dibuat, folder ini boleh Anda pindahkan, ganti nama, atau bagikan ke orang lain. |
| `monthlySubfolders` | `true` = foto dikelompokkan per bulan (`2026-12`, `2027-01`, ...). `false` = semua di satu folder. |
| `includeImageDocuments` | `true` = gambar yang dikirim sebagai **dokumen** (kualitas asli) juga diunggah. |
| `skipViewOnce` | `true` = foto **sekali lihat** tidak disimpan, menghormati keinginan pengirim. |
| `skipDuplicateImages` | `true` = foto yang sama persis (misalnya diteruskan ulang) hanya diunggah sekali. |
| `maxMessageAgeHours` | Foto yang lebih tua dari ini dilewati. Berguna kalau bot sempat mati lama. Isi `0` untuk mematikan batas ini. |
| `maxUploadAttempts` | Berapa kali bot mencoba ulang kalau unggah gagal, sebelum file dipindah ke `data/failed`. |

> Tanda koma dan tanda kutip harus lengkap. Kalau salah, bot akan memberi tahu saat dinyalakan.

---

## Langkah 7. Nyalakan bot dan coba

```bash
npm start
```
Kalau berhasil, terminal menampilkan kira-kira:
```
Google Drive siap. Folder tujuan: "Foto Grup WhatsApp"
Tersambung ke WhatsApp.
Memantau grup "Laporan Lapangan" (1203...@g.us). Foto dari grup lain diabaikan.
```
Coba kirim satu foto ke grup itu dari HP lain. Dalam beberapa detik muncul:
```
Foto masuk antrean: 2026-12-12_08-15-03_Budi-Santoso_3EB0....jpg
Terunggah ke Drive: 2026-12-12_08-15-03_Budi-Santoso_3EB0....jpg
```
Lalu cek folder **Foto Grup WhatsApp** di Google Drive.

Untuk mematikan bot: tekan **Ctrl + C** di terminal.

**Kalau internet putus atau Drive error:** foto tetap disimpan dulu di folder `data/pending` dan diunggah otomatis begitu bisa, juga setelah bot dinyalakan ulang. Tidak ada foto yang hilang.

**Kalau bot mati sebentar:** saat menyala lagi, WhatsApp mengirim pesan yang tertunda dan foto-fotonya tetap diproses (asal tidak lebih tua dari `maxMessageAgeHours`).

---

## Langkah 8. Biar bot jalan terus

### Linux / Raspberry Pi / VPS: pakai pm2
```bash
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
Perintah `pm2 startup` menampilkan satu baris perintah lagi (diawali `sudo`). Salin dan jalankan baris itu, supaya bot otomatis menyala saat komputer dinyalakan ulang.

Perintah berguna:
- `pm2 logs wa-drive-bot` untuk melihat catatan bot secara langsung
- `pm2 restart wa-drive-bot` untuk menyalakan ulang
- `pm2 stop wa-drive-bot` untuk mematikan

### Windows: pakai start-bot.bat
1. Klik dua kali `start-bot.bat` di folder bot. Jendela hitam akan terbuka dan bot berjalan. Kalau bot berhenti karena error, file ini menyalakannya lagi otomatis.
2. Supaya bot menyala sendiri setiap Windows dinyalakan:
   - Tekan **Windows + R**, ketik `shell:startup`, Enter.
   - Klik kanan `start-bot.bat` > **Show more options > Create shortcut**, lalu pindahkan shortcut itu ke folder Startup yang tadi terbuka.
3. Matikan mode tidur: **Settings > System > Power > Screen and sleep**, set "When plugged in, put my device to sleep after" ke **Never**. Kalau komputer tidur, bot ikut berhenti.

(pm2 juga bisa dipakai di Windows, tapi cara di atas lebih sederhana.)

---

## Catatan dan file-file penting

| File/folder | Isi |
|---|---|
| `logs/bot.log` | Catatan kegiatan bot. Lihat di sini kalau ada masalah. |
| `data/wa-auth/` | Sesi login WhatsApp. Hapus folder ini kalau ingin memindai QR ulang. |
| `data/pending/` | Foto yang menunggu diunggah. |
| `data/failed/` | Foto yang gagal diunggah berkali-kali. Bisa Anda unggah manual. |
| `data/state.json` | Catatan foto yang sudah diproses (agar tidak dobel). |

Foto yang masuk **sebelum** bot pertama kali dinyalakan tidak ikut diunggah. Bot hanya memproses foto baru.

---

## Masalah yang sering muncul

| Pesan / gejala | Penyebab dan solusi |
|---|---|
| `config.json belum ada` | Salin `config.example.json` menjadi `config.json` (Langkah 6). |
| `credentials.json belum ada` | Ulangi Langkah 3d, pastikan namanya persis `credentials.json`. |
| `token.json belum ada` | Jalankan `npm run auth-drive` (Langkah 4). |
| `Akses Google Drive ditolak` | Izin Drive kedaluwarsa atau dicabut. Pastikan status aplikasi "In production" (Langkah 3c), lalu jalankan `npm run auth-drive` lagi dan nyalakan ulang bot. Foto yang tertunda tetap aman. |
| `Nomor bot tidak tergabung di grup` | Masukkan nomor cadangan ke grup, atau cek `groupId`. |
| `Perangkat ini sudah dikeluarkan dari WhatsApp` | Hapus folder `data/wa-auth`, jalankan `npm run list-groups`, pindai QR lagi. |
| `Sesi ini dibuka di tempat lain` | Bot berjalan dua kali (misalnya di dua jendela atau dua komputer). Matikan salah satunya. |
| QR tidak muncul / terus putus-sambung | Cek koneksi internet. Beberapa jaringan kantor memblokir WhatsApp Web. |
| Foto tidak terunggah padahal bot jalan | Cek `logs/bot.log`. Pastikan foto dikirim ke grup yang benar dan bukan foto sekali lihat. |

---

## Berhenti memakai bot

1. Matikan bot (Ctrl + C, atau `pm2 delete wa-drive-bot`, atau hapus shortcut di folder Startup).
2. Di HP nomor cadangan: **Perangkat tertaut**, pilih perangkat bot, **Keluar**.
3. Cabut izin Drive di https://myaccount.google.com/permissions (cari "WA Drive Bot").
4. Hapus folder bot. Foto yang sudah ada di Drive tetap aman.
