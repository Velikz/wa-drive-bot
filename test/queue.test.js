import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { UploadQueue, backoffMs, sha256 } from '../src/queue.js';
import { StateStore } from '../src/store.js';
import { tmpDir, silentLogger } from './helpers.js';

function setup({ uploader, maxAttempts = 3 } = {}) {
  const dir = tmpDir();
  let clock = 1_000_000;
  const store = new StateStore(path.join(dir, 'state.json'));
  const q = new UploadQueue({
    dir: path.join(dir, 'pending'),
    failedDir: path.join(dir, 'failed'),
    uploader,
    store,
    logger: silentLogger,
    maxAttempts,
    now: () => clock
  });
  return { dir, q, store, advance: (ms) => (clock += ms) };
}

const meta = { fileName: 'a.jpg', mimetype: 'image/jpeg', month: '2026-12', messageId: 'M1' };

test('jeda coba ulang makin lama, paling lama 1 jam', () => {
  assert.equal(backoffMs(1), 30_000);
  assert.equal(backoffMs(2), 60_000);
  assert.equal(backoffMs(10), 3_600_000);
});

test('foto diunggah lalu dihapus dari antrean', async () => {
  const calls = [];
  const { q, store, dir } = setup({ uploader: { upload: async (j) => { calls.push({ ...j, size: fs.statSync(j.filePath).size }); return { id: 'drv1' }; } } });
  const buf = Buffer.from('gambar');
  q.enqueue(buf, meta);
  assert.equal(await q.processDue(), 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].size, buf.length);
  assert.equal(calls[0].fileName, 'a.jpg');
  assert.equal(calls[0].month, '2026-12');
  assert.equal(fs.readdirSync(path.join(dir, 'pending')).length, 0);
  assert.ok(store.hasHash(sha256(buf)));
  assert.ok(q.isDuplicate(sha256(buf)));
});

test('gagal unggah dicoba lagi setelah jeda, lalu berhasil', async () => {
  let n = 0;
  const { q, advance } = setup({ uploader: { upload: async () => { n++; if (n === 1) throw new Error('ECONNRESET'); return { id: 'x' }; } } });
  q.enqueue(Buffer.from('a'), meta);
  assert.equal(await q.processDue(), 0);
  const [job] = q.listJobs();
  assert.equal(job.attempts, 1);
  assert.match(job.lastError, /ECONNRESET/);
  assert.equal(await q.processDue(), 0, 'belum waktunya');
  assert.equal(n, 1);
  advance(30_000);
  assert.equal(await q.processDue(), 1);
  assert.equal(q.listJobs().length, 0);
});

test('setelah batas percobaan, foto dipindah ke data/failed (tidak dibuang)', async () => {
  const { q, advance, dir } = setup({ maxAttempts: 2, uploader: { upload: async () => { throw new Error('500'); } } });
  q.enqueue(Buffer.from('a'), meta);
  await q.processDue();
  advance(10 * 60_000);
  await q.processDue();
  assert.equal(q.listJobs().length, 0);
  const failed = fs.readdirSync(path.join(dir, 'failed'));
  assert.equal(failed.length, 2);
});

test('error login Drive tidak menghabiskan jatah percobaan', async () => {
  const err = Object.assign(new Error('invalid_grant'), { code: 400 });
  const { q, advance } = setup({ maxAttempts: 1, uploader: { upload: async () => { throw err; } } });
  q.enqueue(Buffer.from('a'), meta);
  await q.processDue();
  advance(2 * 3_600_000);
  await q.processDue();
  const [job] = q.listJobs();
  assert.equal(job.attempts, 0);
});

test('antrean bertahan saat bot dinyalakan ulang', async () => {
  const { q, dir } = setup({ uploader: { upload: async () => { throw new Error('offline'); } } });
  q.enqueue(Buffer.from('a'), meta);
  await q.processDue();
  const store2 = new StateStore(path.join(dir, 'state.json'));
  const got = [];
  const q2 = new UploadQueue({
    dir: path.join(dir, 'pending'), uploader: { upload: async (j) => { got.push(j.fileName); return {}; } },
    store: store2, logger: silentLogger, now: () => Date.now() + 10 * 3_600_000
  });
  assert.equal(await q2.processDue(), 1);
  assert.deepEqual(got, ['a.jpg']);
});
