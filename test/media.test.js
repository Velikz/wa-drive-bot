import test from 'node:test';
import assert from 'node:assert/strict';
import { extractImage, buildFileName, sanitizePart, senderLabel, extensionFor } from '../src/media.js';
import { DEFAULT_CONFIG } from '../src/config.js';
import { imageMsg } from './helpers.js';

const cfg = { ...DEFAULT_CONFIG };

test('foto biasa dikenali', () => {
  const info = extractImage(imageMsg(), cfg);
  assert.equal(info.kind, 'photo');
  assert.equal(info.mimetype, 'image/jpeg');
  assert.equal(info.caption, 'nota');
});

test('foto di pesan sementara (disappearing) tetap dikenali', () => {
  assert.equal(extractImage(imageMsg({ wrap: 'ephemeral' }), cfg).kind, 'photo');
});

test('foto sekali lihat dilewati kecuali diizinkan', () => {
  assert.equal(extractImage(imageMsg({ wrap: 'viewOnce' }), cfg), null);
  assert.equal(extractImage(imageMsg({ wrap: 'viewOnce' }), { ...cfg, skipViewOnce: false }).kind, 'photo');
});

test('gambar yang dikirim sebagai dokumen', () => {
  const msg = { key: { remoteJid: 'G1@g.us', id: 'X' }, message: { documentMessage: { mimetype: 'image/png', fileName: 'struk belanja.png' } } };
  const info = extractImage(msg, cfg);
  assert.equal(info.kind, 'document');
  assert.equal(info.originalName, 'struk belanja.png');
  assert.equal(extractImage(msg, { ...cfg, includeImageDocuments: false }), null);
});

test('gambar dokumen dengan caption (documentWithCaptionMessage)', () => {
  const msg = { message: { documentWithCaptionMessage: { message: { documentMessage: { mimetype: 'image/jpeg', fileName: 'a.jpg', caption: 'hai' } } } } };
  assert.equal(extractImage(msg, cfg).caption, 'hai');
});

test('PDF, teks, dan video bukan gambar', () => {
  assert.equal(extractImage({ message: { documentMessage: { mimetype: 'application/pdf', fileName: 'a.pdf' } } }, cfg), null);
  assert.equal(extractImage({ message: { conversation: 'halo' } }, cfg), null);
  assert.equal(extractImage({ message: { videoMessage: { mimetype: 'video/mp4' } } }, cfg), null);
  assert.equal(extractImage({ message: null }, cfg), null);
});

test('nama file foto', () => {
  const name = buildFileName({
    date: new Date(2026, 11, 12, 8, 5, 3),
    sender: 'Budi Santoso',
    messageId: '3EB0A1B2C3D4E5F6',
    info: { kind: 'photo', mimetype: 'image/jpeg', originalName: '' }
  });
  assert.equal(name, '2026-12-12_08-05-03_Budi-Santoso_3EB0A1B2C3D4.jpg');
});

test('nama file dokumen memakai nama aslinya', () => {
  const name = buildFileName({
    date: new Date(2026, 0, 2, 13, 0, 0),
    sender: 'Siti/../Ani',
    messageId: 'X',
    info: { kind: 'document', mimetype: 'image/png', originalName: 'struk belanja.PNG' }
  });
  assert.equal(name, '2026-01-02_13-00-00_SitiAni_struk-belanja.png');
});

test('karakter aneh dan emoji dibersihkan', () => {
  assert.equal(sanitizePart('Pak Joko 🙏 <RT 05>'), 'Pak-Joko-RT-05');
  assert.equal(sanitizePart('   '), 'tanpa-nama');
  assert.equal(sanitizePart('José'), 'Jose');
});

test('nama pengirim jatuh ke nomor kalau tak ada nama profil', () => {
  assert.equal(senderLabel({ key: { participant: '628123:4@s.whatsapp.net' } }), '628123');
  assert.equal(senderLabel({ pushName: 'Ani', key: {} }), 'Ani');
});

test('ekstensi file', () => {
  assert.equal(extensionFor('image/webp', ''), 'webp');
  assert.equal(extensionFor('', 'x.HEIC'), 'heic');
  assert.equal(extensionFor('', ''), 'jpg');
});
