import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeJsonAtomic } from './store.js';
import { isAuthError } from './drive.js';

// Antrean unggahan yang disimpan di disk (data/pending). Foto disimpan dulu ke
// disk, lalu diunggah. Kalau internet putus atau Drive error, foto tetap aman
// dan dicoba lagi nanti, juga setelah bot dimatikan lalu dinyalakan lagi.

export function backoffMs(attempts, { baseMs = 30_000, maxMs = 60 * 60_000 } = {}) {
  return Math.min(baseMs * 2 ** Math.max(0, attempts - 1), maxMs);
}

export function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export class UploadQueue {
  constructor({ dir, failedDir, uploader, store, logger, maxAttempts = 20, now = () => Date.now(), pollMs = 5000 }) {
    this.dir = dir;
    this.failedDir = failedDir || path.join(path.dirname(dir), 'failed');
    this.uploader = uploader;
    this.store = store;
    this.logger = logger;
    this.maxAttempts = maxAttempts;
    this.now = now;
    this.pollMs = pollMs;
    this.running = false;
    this.timer = null;
    this.busy = false;
    fs.mkdirSync(this.dir, { recursive: true });
  }

  listJobs() {
    return fs
      .readdirSync(this.dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  pendingHashes() {
    return new Set(this.listJobs().map((j) => j.hash).filter(Boolean));
  }

  /** Cek apakah foto yang sama persis sudah pernah diunggah / sedang antre. */
  isDuplicate(hash) {
    return this.store.hasHash(hash) || this.pendingHashes().has(hash);
  }

  /** Simpan foto ke antrean. meta: { fileName, mimetype, month, description, messageId } */
  enqueue(buffer, meta, hash = sha256(buffer)) {
    const id = `${this.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const ext = path.extname(meta.fileName) || '.bin';
    const dataFile = `${id}${ext}`;
    fs.writeFileSync(path.join(this.dir, dataFile), buffer);
    const job = {
      id,
      dataFile,
      hash,
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: this.now(),
      ...meta
    };
    writeJsonAtomic(path.join(this.dir, `${id}.json`), job);
    this.kick();
    return job;
  }

  removeJob(job) {
    for (const f of [`${job.id}.json`, job.dataFile]) {
      try {
        fs.unlinkSync(path.join(this.dir, f));
      } catch {
        /* sudah terhapus */
      }
    }
  }

  moveToFailed(job) {
    fs.mkdirSync(this.failedDir, { recursive: true });
    for (const f of [job.dataFile, `${job.id}.json`]) {
      try {
        fs.renameSync(path.join(this.dir, f), path.join(this.failedDir, f));
      } catch {
        /* abaikan */
      }
    }
  }

  saveJob(job) {
    writeJsonAtomic(path.join(this.dir, `${job.id}.json`), job);
  }

  /** Proses semua pekerjaan yang sudah waktunya. Mengembalikan jumlah yang berhasil. */
  async processDue() {
    if (this.busy) return 0;
    this.busy = true;
    let ok = 0;
    try {
      for (const job of this.listJobs()) {
        if (job.nextAttemptAt > this.now()) continue;
        const filePath = path.join(this.dir, job.dataFile);
        if (!fs.existsSync(filePath)) {
          this.logger?.warn(`File antrean hilang, dilewati: ${job.fileName}`);
          this.removeJob(job);
          continue;
        }
        try {
          const res = await this.uploader.upload({ ...job, filePath });
          if (job.hash) this.store.addHash(job.hash);
          this.removeJob(job);
          ok++;
          this.logger?.info(`Terunggah ke Drive: ${job.fileName} (id ${res?.id ?? '-'})`);
        } catch (err) {
          const auth = isAuthError(err);
          // Error izin/login tidak dihitung sebagai percobaan, supaya foto tidak
          // dibuang selama Anda belum sempat menjalankan "npm run auth-drive" lagi.
          if (!auth) job.attempts += 1;
          job.lastError = String(err?.message || err).slice(0, 300);
          if (!auth && job.attempts >= this.maxAttempts) {
            this.moveToFailed(job);
            this.logger?.error(`Gagal ${job.attempts}x, dipindah ke data/failed: ${job.fileName}`, err);
            continue;
          }
          const wait = auth ? backoffMs(99) : backoffMs(job.attempts);
          job.nextAttemptAt = this.now() + wait;
          this.saveJob(job);
          if (auth) {
            this.logger?.error(
              `Akses Google Drive ditolak (token kedaluwarsa atau dicabut). Jalankan "npm run auth-drive" lalu nyalakan ulang bot. Foto tetap tersimpan di antrean: ${job.fileName}`
            );
          } else {
            this.logger?.warn(
              `Unggah gagal (percobaan ${job.attempts}/${this.maxAttempts}), dicoba lagi dalam ${Math.round(wait / 1000)} detik: ${job.fileName} - ${job.lastError}`
            );
          }
        }
      }
    } finally {
      this.busy = false;
    }
    return ok;
  }

  kick() {
    if (!this.running) return;
    setImmediate(() => this.processDue().catch((e) => this.logger?.error('Antrean error', e)));
  }

  start() {
    if (this.running) return;
    this.running = true;
    const n = this.listJobs().length;
    if (n) this.logger?.info(`Ada ${n} foto di antrean dari sebelumnya, akan diunggah.`);
    this.timer = setInterval(() => {
      this.processDue().catch((e) => this.logger?.error('Antrean error', e));
    }, this.pollMs);
    this.kick();
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
