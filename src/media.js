import { normalizeMessageContent } from '@whiskeysockets/baileys';

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff'
};

export function toNumber(ts) {
  if (ts == null) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toNumber === 'function') return ts.toNumber();
  return Number(ts) || 0;
}

export function isViewOnce(rawMessage) {
  if (!rawMessage) return false;
  if (rawMessage.viewOnceMessage || rawMessage.viewOnceMessageV2 || rawMessage.viewOnceMessageV2Extension) return true;
  const inner = normalizeMessageContent(rawMessage);
  return Boolean(inner?.imageMessage?.viewOnce);
}

/**
 * Lihat apakah pesan berisi gambar. Hasilnya null kalau bukan gambar,
 * atau { kind: 'photo'|'document', mimetype, originalName, caption }.
 */
export function extractImage(waMessage, cfg) {
  const raw = waMessage?.message;
  if (!raw) return null;
  if (cfg.skipViewOnce && isViewOnce(raw)) return null;

  const content = normalizeMessageContent(raw);
  if (!content) return null;

  if (content.imageMessage) {
    const m = content.imageMessage;
    return {
      kind: 'photo',
      mimetype: m.mimetype || 'image/jpeg',
      originalName: '',
      caption: m.caption || ''
    };
  }

  if (cfg.includeImageDocuments && content.documentMessage) {
    const d = content.documentMessage;
    const mime = (d.mimetype || '').toLowerCase();
    const name = d.fileName || '';
    const looksLikeImage = mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?)$/i.test(name);
    if (looksLikeImage) {
      return {
        kind: 'document',
        mimetype: mime || 'application/octet-stream',
        originalName: name,
        caption: d.caption || ''
      };
    }
  }
  return null;
}

export function sanitizePart(text, maxLen = 40) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}._ -]/gu, '')
    .replace(/\.{2,}/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, maxLen) || 'tanpa-nama';
}

function pad(n) {
  return String(n).padStart(2, '0');
}

export function formatStamp(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  );
}

export function monthKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function extensionFor(mimetype, originalName) {
  const fromName = /\.([A-Za-z0-9]{2,5})$/.exec(originalName || '');
  if (fromName) return fromName[1].toLowerCase();
  return EXT_BY_MIME[(mimetype || '').toLowerCase()] || 'jpg';
}

/** Nama pengirim: nama profil WhatsApp, kalau tidak ada pakai nomornya. */
export function senderLabel(waMessage) {
  if (waMessage.pushName) return waMessage.pushName;
  const jid = waMessage.key?.participantAlt || waMessage.key?.participant || '';
  return jid.split('@')[0].split(':')[0] || 'tanpa-nama';
}

/**
 * Contoh hasil:
 *  foto biasa  : 2026-12-12_08-15-03_Budi-Santoso_3EB0A1B2C3.jpg
 *  foto dokumen: 2026-12-12_08-15-03_Budi-Santoso_struk-belanja.png
 */
export function buildFileName({ date, sender, messageId, info }) {
  const stamp = formatStamp(date);
  const who = sanitizePart(sender, 30);
  const ext = extensionFor(info.mimetype, info.originalName);
  let tail;
  if (info.kind === 'document' && info.originalName) {
    tail = sanitizePart(info.originalName.replace(/\.[^.]+$/, ''), 60);
  } else {
    tail = sanitizePart(messageId, 12);
  }
  return `${stamp}_${who}_${tail}.${ext}`;
}
