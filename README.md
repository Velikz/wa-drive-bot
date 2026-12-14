# wa-drive-bot

Bot yang mengunggah foto dari **satu** grup WhatsApp ke satu folder Google Drive. Foto dari grup lain dan chat pribadi diabaikan.

Panduan pasang lengkap ada di **PANDUAN.md**.

Ringkasnya:

```bash
npm install
npm run auth-drive     # hubungkan Google Drive (perlu credentials.json)
npm run list-groups    # pindai QR, lihat groupId
cp config.example.json config.json   # isi groupId
npm start
```

Isi folder:

- `src/index.js` program utama (`--list-groups` untuk daftar grup)
- `src/whatsapp.js` koneksi WhatsApp (Baileys), QR, sambung ulang otomatis
- `src/handler.js` memilih foto dari grup sasaran saja
- `src/media.js` mengenali gambar dan membuat nama file
- `src/queue.js` antrean di disk dengan coba ulang
- `src/drive.js` unggah ke Google Drive (izin drive.file)
- `src/auth-drive.js` login Google sekali, menyimpan token.json
- `test/` uji otomatis (`npm test`)

Catatan: koneksi WhatsApp memakai library tidak resmi, jadi nomor yang dipakai bisa diblokir. Pakai nomor cadangan.
