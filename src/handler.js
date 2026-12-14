import { extractImage, buildFileName, senderLabel, toNumber, monthKey } from './media.js';
import { sha256 } from './queue.js';

/**
 * Membuat fungsi yang memeriksa satu pesan WhatsApp masuk.
 * Hanya foto dari grup sasaran yang dimasukkan ke antrean unggah.
 *
 * deps.download(msg) harus mengembalikan Buffer isi foto.
 * Hasil fungsi berupa teks singkat (untuk log/uji): 'queued', 'not-target', dst.
 */
export function createMessageHandler({ cfg, getTargetGroupId, store, queue, download, logger, now = () => Date.now() }) {
  return async function handle(msg) {
    const jid = msg?.key?.remoteJid;
    const target = getTargetGroupId();
    if (!target || jid !== target) return 'not-target';

    const info = extractImage(msg, cfg);
    if (!info) return 'not-image';

    const msgId = msg.key.id;
    const key = `${jid}|${msgId}`;
    if (store.hasMessage(key)) return 'already-processed';

    const tsSec = toNumber(msg.messageTimestamp) || Math.floor(now() / 1000);
    const ageHours = (now() / 1000 - tsSec) / 3600;
    if (cfg.maxMessageAgeHours > 0 && ageHours > cfg.maxMessageAgeHours) {
      store.markMessage(key);
      return 'too-old';
    }

    let buffer;
    try {
      buffer = await download(msg);
    } catch (err) {
      // Tidak ditandai "sudah diproses" agar bisa dicoba lagi kalau pesan datang ulang.
      logger?.warn(`Gagal mengunduh foto dari WhatsApp (pesan ${msgId})`, err);
      return 'download-failed';
    }

    const hash = sha256(buffer);
    if (cfg.skipDuplicateImages && queue.isDuplicate(hash)) {
      store.markMessage(key);
      logger?.info(`Foto sama sudah pernah diunggah, dilewati (pesan ${msgId})`);
      return 'duplicate';
    }

    const date = new Date(tsSec * 1000);
    const sender = senderLabel(msg);
    const fileName = buildFileName({ date, sender, messageId: msgId, info });
    const description = [`Dari: ${sender}`, info.caption ? `Keterangan: ${info.caption}` : '']
      .filter(Boolean)
      .join('\n');

    queue.enqueue(
      buffer,
      { fileName, mimetype: info.mimetype, month: monthKey(date), description, messageId: msgId },
      hash
    );
    store.markMessage(key);
    logger?.info(`Foto masuk antrean: ${fileName}`);
    return 'queued';
  };
}
