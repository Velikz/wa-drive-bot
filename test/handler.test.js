import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMessageHandler } from '../src/handler.js';
import { UploadQueue } from '../src/queue.js';
import { StateStore } from '../src/store.js';
import { DEFAULT_CONFIG } from '../src/config.js';
import { tmpDir, silentLogger, imageMsg } from './helpers.js';

const NOW = 1765580000 * 1000 + 60_000;

function setup({ cfg = {}, download } = {}) {
  const dir = tmpDir();
  const store = new StateStore(path.join(dir, 'state.json'));
  const queue = new UploadQueue({ dir: path.join(dir, 'pending'), uploader: { upload: async () => ({}) }, store, logger: silentLogger });
  let downloads = 0;
  const handle = createMessageHandler({
    cfg: { ...DEFAULT_CONFIG, ...cfg },
    getTargetGroupId: () => 'G1@g.us',
    store,
    queue,
    download: download || (async (m) => { downloads++; return Buffer.from('foto-' + m.key.id); }),
    logger: silentLogger,
    now: () => NOW
  });
  return { handle, queue, store, downloads: () => downloads };
}

test('foto dari grup lain tidak disentuh sama sekali', async () => {
  const s = setup();
  assert.equal(await s.handle(imageMsg({ jid: 'LAIN@g.us' })), 'not-target');
  assert.equal(await s.handle(imageMsg({ jid: '628123@s.whatsapp.net' })), 'not-target');
  assert.equal(s.downloads(), 0);
  assert.equal(s.queue.listJobs().length, 0);
});

test('foto dari grup sasaran masuk antrean dengan nama dan keterangan', async () => {
  const s = setup();
  assert.equal(await s.handle(imageMsg()), 'queued');
  const [job] = s.queue.listJobs();
  assert.match(job.fileName, /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_Budi-Santoso_ABC123\.jpg$/);
  assert.match(job.description, /Dari: Budi Santoso/);
  assert.match(job.description, /Keterangan: nota/);
  assert.match(job.month, /^\d{4}-\d{2}$/);
});

test('pesan yang sama tidak diproses dua kali', async () => {
  const s = setup();
  await s.handle(imageMsg());
  assert.equal(await s.handle(imageMsg()), 'already-processed');
  assert.equal(s.downloads(), 1);
});

test('foto sama persis yang diteruskan ulang dilewati', async () => {
  const s = setup({ download: async () => Buffer.from('sama') });
  assert.equal(await s.handle(imageMsg({ id: 'A' })), 'queued');
  assert.equal(await s.handle(imageMsg({ id: 'B' })), 'duplicate');
  assert.equal(s.queue.listJobs().length, 1);
});

test('lewati duplikat bisa dimatikan', async () => {
  const s = setup({ cfg: { skipDuplicateImages: false }, download: async () => Buffer.from('sama') });
  await s.handle(imageMsg({ id: 'A' }));
  assert.equal(await s.handle(imageMsg({ id: 'B' })), 'queued');
});

test('teks biasa di grup sasaran diabaikan', async () => {
  const s = setup();
  assert.equal(await s.handle({ key: { remoteJid: 'G1@g.us', id: 'T' }, message: { conversation: 'halo' } }), 'not-image');
});

test('foto yang terlalu lama dilewati', async () => {
  const s = setup();
  assert.equal(await s.handle(imageMsg({ ts: 1765580000 - 4 * 24 * 3600 })), 'too-old');
  assert.equal(s.downloads(), 0);
});

test('gagal unduh dari WhatsApp tidak menandai pesan, jadi bisa dicoba lagi', async () => {
  let fail = true;
  const s = setup({ download: async () => { if (fail) throw new Error('410'); return Buffer.from('x'); } });
  assert.equal(await s.handle(imageMsg()), 'download-failed');
  fail = false;
  assert.equal(await s.handle(imageMsg()), 'queued');
});
