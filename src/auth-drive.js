// Menghubungkan bot ke Google Drive Anda (cukup sekali).
// Jalankan: npm run auth-drive
// Hasilnya disimpan di token.json. Jangan bagikan file itu ke siapa pun.
import http from 'node:http';
import crypto from 'node:crypto';
import { PATHS } from './paths.js';
import { createOAuthClient, SCOPES } from './drive.js';
import { writeJsonAtomic } from './store.js';

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function main() {
  const server = http.createServer();
  const port = await listen(server);
  const redirectUri = `http://127.0.0.1:${port}`;
  const client = createOAuthClient(PATHS.credentials, redirectUri);
  const state = crypto.randomBytes(16).toString('hex');

  const url = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state
  });

  console.log('\n1. Buka alamat ini di browser pada KOMPUTER INI:\n');
  console.log(url);
  console.log('\n2. Pilih akun Google yang Drive-nya akan dipakai, lalu izinkan.');
  console.log('3. Kembali ke jendela ini. Menunggu...\n');

  const code = await new Promise((resolve, reject) => {
    server.on('request', (req, res) => {
      const u = new URL(req.url, redirectUri);
      if (u.pathname !== '/') {
        res.writeHead(404).end();
        return;
      }
      const err = u.searchParams.get('error');
      if (err) {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Izin dibatalkan. Anda boleh menutup halaman ini.');
        reject(new Error(`Izin ditolak: ${err}`));
        return;
      }
      if (u.searchParams.get('state') !== state) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Permintaan tidak cocok. Ulangi npm run auth-drive.');
        return;
      }
      res
        .writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('Berhasil! Bot sudah terhubung ke Google Drive. Silakan tutup halaman ini dan kembali ke jendela terminal.');
      resolve(u.searchParams.get('code'));
    });
  });
  server.close();

  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error('Google tidak memberi refresh_token. Buka https://myaccount.google.com/permissions, hapus akses aplikasi bot, lalu ulangi.');
  }
  writeJsonAtomic(PATHS.token, tokens);
  console.log('Selesai. token.json tersimpan. Sekarang jalankan: npm start\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nGagal:', err.message, '\n');
  process.exit(1);
});
