import fs from 'node:fs';
import path from 'node:path';

// Menyimpan catatan pesan yang sudah diproses, sidik jari (hash) foto yang sudah
// diunggah, dan ID folder Drive. Disimpan di data/state.json.
const MAX_IDS = 20000;
const MAX_HASHES = 50000;

export function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

export class StateStore {
  constructor(file) {
    this.file = file;
    this.data = { processedIds: [], hashes: [], folders: {} };
    if (fs.existsSync(file)) {
      try {
        this.data = { ...this.data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
      } catch {
        // File rusak: simpan cadangannya, mulai dari kosong.
        fs.renameSync(file, `${file}.rusak-${Date.now()}`);
      }
    }
    this.ids = new Set(this.data.processedIds);
    this.hashSet = new Set(this.data.hashes);
  }

  save() {
    this.data.processedIds = [...this.ids].slice(-MAX_IDS);
    this.data.hashes = [...this.hashSet].slice(-MAX_HASHES);
    this.ids = new Set(this.data.processedIds);
    this.hashSet = new Set(this.data.hashes);
    writeJsonAtomic(this.file, this.data);
  }

  hasMessage(id) {
    return this.ids.has(id);
  }

  markMessage(id) {
    this.ids.add(id);
    this.save();
  }

  hasHash(h) {
    return this.hashSet.has(h);
  }

  addHash(h) {
    this.hashSet.add(h);
    this.save();
  }

  getFolder(key) {
    return this.data.folders[key];
  }

  setFolder(key, id) {
    this.data.folders[key] = id;
    this.save();
  }
}
