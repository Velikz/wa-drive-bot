import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wa-drive-bot-test-'));
}

export const silentLogger = { info() {}, warn() {}, error() {} };

export function imageMsg({ jid = 'G1@g.us', id = 'ABC123', ts = 1765580000, pushName = 'Budi Santoso', wrap } = {}) {
  let message = { imageMessage: { mimetype: 'image/jpeg', caption: 'nota' } };
  if (wrap === 'ephemeral') message = { ephemeralMessage: { message } };
  if (wrap === 'viewOnce') message = { viewOnceMessageV2: { message } };
  return { key: { remoteJid: jid, id, participant: '628111@s.whatsapp.net' }, messageTimestamp: ts, pushName, message };
}
