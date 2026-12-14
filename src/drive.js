import fs from 'node:fs';
import { google } from 'googleapis';
import { writeJsonAtomic } from './store.js';

// Izin "drive.file": bot hanya bisa melihat dan mengubah file/folder yang dibuatnya
// sendiri. Foto dan dokumen lain di Drive Anda tidak bisa dibaca bot.
export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export function readClientSecrets(credentialsFile) {
  if (!fs.existsSync(credentialsFile)) {
    throw new Error('credentials.json belum ada. Unduh dari Google Cloud Console (OAuth client jenis "Desktop app") dan taruh di folder bot.');
  }
  const json = JSON.parse(fs.readFileSync(credentialsFile, 'utf8'));
  const c = json.installed || json.web;
  if (!c?.client_id || !c?.client_secret) {
    throw new Error('credentials.json tidak berisi client_id/client_secret. Pastikan jenis OAuth client-nya "Desktop app".');
  }
  return c;
}

export function createOAuthClient(credentialsFile, redirectUri) {
  const c = readClientSecrets(credentialsFile);
  return new google.auth.OAuth2(c.client_id, c.client_secret, redirectUri);
}

/** Klien OAuth yang sudah login, memakai token.json hasil "npm run auth-drive". */
export function loadAuthorizedClient(credentialsFile, tokenFile, logger) {
  readClientSecrets(credentialsFile);
  if (!fs.existsSync(tokenFile)) {
    throw new Error('token.json belum ada. Jalankan "npm run auth-drive" dulu untuk menghubungkan Google Drive.');
  }
  const client = createOAuthClient(credentialsFile);
  const saved = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
  if (!saved.refresh_token) {
    throw new Error('token.json tidak punya refresh_token. Hapus token.json lalu jalankan "npm run auth-drive" lagi.');
  }
  client.setCredentials(saved);
  // Google kadang memberi token baru; simpan agar tidak perlu login ulang.
  client.on('tokens', (tokens) => {
    const merged = { ...saved, ...tokens };
    if (!tokens.refresh_token) merged.refresh_token = saved.refresh_token;
    Object.assign(saved, merged);
    try {
      writeJsonAtomic(tokenFile, saved);
    } catch (err) {
      logger?.warn('Gagal menyimpan token baru', err);
    }
  });
  return client;
}

function escapeQuery(s) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function isAuthError(err) {
  const msg = String(err?.response?.data?.error || err?.message || '');
  return err?.code === 401 || err?.status === 401 || /invalid_grant|unauthorized_client|invalid_client/i.test(msg);
}

export class DriveUploader {
  constructor({ auth, store, rootFolderName, monthlySubfolders, logger, driveApi }) {
    this.drive = driveApi || google.drive({ version: 'v3', auth });
    this.store = store;
    this.rootFolderName = rootFolderName;
    this.monthlySubfolders = monthlySubfolders;
    this.logger = logger;
    this.folderPromises = new Map();
  }

  async folderStillExists(id) {
    try {
      const res = await this.drive.files.get({ fileId: id, fields: 'id,trashed' });
      return !res.data.trashed;
    } catch (err) {
      if (err?.code === 404 || err?.status === 404) return false;
      throw err;
    }
  }

  async findOrCreateFolder(name, parentId) {
    let q = `mimeType='${FOLDER_MIME}' and name='${escapeQuery(name)}' and trashed=false`;
    q += parentId ? ` and '${parentId}' in parents` : ` and 'root' in parents`;
    const found = await this.drive.files.list({ q, fields: 'files(id,name)', pageSize: 1, spaces: 'drive' });
    if (found.data.files?.length) return found.data.files[0].id;
    const created = await this.drive.files.create({
      requestBody: { name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined },
      fields: 'id'
    });
    this.logger?.info(`Folder Drive dibuat: ${name}`);
    return created.data.id;
  }

  /** Ambil ID folder (dari catatan, atau cari/buat di Drive). */
  async ensureFolder(key, name, parentId) {
    if (this.folderPromises.has(key)) return this.folderPromises.get(key);
    const p = (async () => {
      const known = this.store.getFolder(key);
      if (known && (await this.folderStillExists(known))) return known;
      const id = await this.findOrCreateFolder(name, parentId);
      this.store.setFolder(key, id);
      return id;
    })();
    this.folderPromises.set(key, p);
    try {
      return await p;
    } catch (err) {
      this.folderPromises.delete(key);
      throw err;
    }
  }

  async targetFolder(month) {
    const rootId = await this.ensureFolder('root', this.rootFolderName, null);
    if (!this.monthlySubfolders || !month) return rootId;
    return this.ensureFolder(`month:${month}`, month, rootId);
  }

  /** Unggah satu file. job: { filePath, fileName, mimetype, month, description } */
  async upload(job) {
    const parent = await this.targetFolder(job.month);
    const res = await this.drive.files.create({
      requestBody: { name: job.fileName, parents: [parent], description: job.description || undefined },
      media: { mimeType: job.mimetype, body: fs.createReadStream(job.filePath) },
      fields: 'id,name'
    });
    return res.data;
  }

  /** Dipakai saat bot menyala: cek bahwa Drive bisa diakses. */
  async check() {
    await this.targetFolder(null);
  }
}
