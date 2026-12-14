import fs from 'node:fs';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  Browsers
} from '@whiskeysockets/baileys';

/**
 * Menghubungkan ke WhatsApp seperti WhatsApp Web (memindai QR sekali,
 * sesi disimpan di data/wa-auth). Tersambung ulang otomatis kalau putus.
 *
 * onOpen(sock)     : dipanggil setiap kali tersambung.
 * onMessage(msg)   : dipanggil untuk setiap pesan baru.
 */
export async function startWhatsApp({ authDir, logger, onOpen, onMessage, onLoggedOut }) {
  fs.mkdirSync(authDir, { recursive: true });
  const baileysLogger = pino({ level: 'warn' });
  let retry = 0;
  let current = null;
  let stopped = false;

  async function connect() {
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch {
      /* pakai versi bawaan library */
    }

    const sock = makeWASocket({
      auth: state,
      version,
      logger: baileysLogger,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false, // supaya HP Anda tetap menerima notifikasi
      syncFullHistory: false
    });
    current = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (u) => {
      if (u.qr) {
        logger.info('Pindai QR di bawah ini dari HP nomor bot: WhatsApp > Perangkat tertaut > Tautkan perangkat');
        qrcode.generate(u.qr, { small: true });
      }
      if (u.connection === 'open') {
        retry = 0;
        logger.info('Tersambung ke WhatsApp.');
        try {
          await onOpen?.(sock);
        } catch (err) {
          logger.error('Gagal menyiapkan setelah tersambung', err);
          if (err?.fatal) process.exit(1);
        }
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          logger.error('Perangkat ini sudah dikeluarkan dari WhatsApp. Hapus folder data/wa-auth lalu jalankan bot lagi untuk memindai QR baru.');
          onLoggedOut?.();
          return;
        }
        if (code === DisconnectReason.connectionReplaced) {
          logger.error('Sesi ini dibuka di tempat lain (bot jalan dua kali?). Matikan salah satunya.');
        }
        if (stopped) return;
        retry += 1;
        const wait = code === DisconnectReason.restartRequired ? 1000 : Math.min(5000 * retry, 60_000);
        logger.warn(`Koneksi WhatsApp putus (kode ${code ?? '-'}), sambung ulang dalam ${Math.round(wait / 1000)} detik.`);
        setTimeout(() => connect().catch((e) => logger.error('Gagal sambung ulang', e)), wait);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const msg of messages) {
        try {
          await onMessage?.(msg, sock);
        } catch (err) {
          logger.error('Error saat memproses pesan', err);
        }
      }
    });

    return sock;
  }

  await connect();

  return {
    get sock() {
      return current;
    },
    stop() {
      stopped = true;
      try {
        current?.end(undefined);
      } catch {
        /* abaikan */
      }
    }
  };
}

/** Unduh isi foto. Kalau link lama kedaluwarsa, minta WhatsApp mengirim ulang. */
export function makeDownloader(getSock, logger) {
  const quiet = pino({ level: 'silent' });
  return async (msg) => {
    const sock = getSock();
    return downloadMediaMessage(msg, 'buffer', {}, {
      logger: quiet,
      reuploadRequest: (m) => sock.updateMediaMessage(m)
    });
  };
}
