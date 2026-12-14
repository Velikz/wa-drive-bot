import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DriveUploader, isAuthError } from '../src/drive.js';
import { StateStore } from '../src/store.js';
import { tmpDir, silentLogger } from './helpers.js';

function fakeDrive() {
  const files = new Map();
  let n = 0;
  const api = {
    calls: { list: 0, create: 0 },
    files: {
      async list({ q }) {
        api.calls.list++;
        const name = /name='((?:\\'|[^'])*)'/.exec(q)[1].replace(/\\'/g, "'");
        const parent = /'([^']+)' in parents/.exec(q)[1];
        const hit = [...files.values()].filter((f) => f.folder && f.name === name && f.parent === parent && !f.trashed);
        return { data: { files: hit.map((f) => ({ id: f.id, name: f.name })) } };
      },
      async create({ requestBody, media }) {
        api.calls.create++;
        const id = 'id' + ++n;
        const parent = requestBody.parents ? requestBody.parents[0] : 'root';
        let size = 0;
        if (media) for await (const c of media.body) size += c.length;
        files.set(id, { id, name: requestBody.name, parent, folder: !media, size, description: requestBody.description });
        return { data: { id, name: requestBody.name } };
      },
      async get({ fileId }) {
        const f = files.get(fileId);
        if (!f) throw Object.assign(new Error('not found'), { code: 404 });
        return { data: { id: f.id, trashed: !!f.trashed } };
      }
    }
  };
  return { api, files };
}

function setup(monthly = true) {
  const dir = tmpDir();
  const store = new StateStore(path.join(dir, 'state.json'));
  const { api, files } = fakeDrive();
  const up = new DriveUploader({ store, rootFolderName: "Foto Grup's WA", monthlySubfolders: monthly, logger: silentLogger, driveApi: api });
  const filePath = path.join(dir, 'f.jpg');
  fs.writeFileSync(filePath, Buffer.alloc(1234));
  return { dir, store, api, files, up, filePath };
}

test('folder utama dan folder bulan dibuat sekali lalu dipakai ulang', async () => {
  const { up, files, filePath, api } = setup();
  await up.upload({ filePath, fileName: 'a.jpg', mimetype: 'image/jpeg', month: '2026-12', description: 'Dari: Ani' });
  await up.upload({ filePath, fileName: 'b.jpg', mimetype: 'image/jpeg', month: '2026-12' });
  await up.upload({ filePath, fileName: 'c.jpg', mimetype: 'image/jpeg', month: '2027-01' });
  const folders = [...files.values()].filter((f) => f.folder);
  assert.deepEqual(folders.map((f) => f.name).sort(), ['2026-12', '2027-01', "Foto Grup's WA"]);
  const root = folders.find((f) => f.parent === 'root');
  const dec = folders.find((f) => f.name === '2026-12');
  assert.equal(dec.parent, root.id);
  const a = [...files.values()].find((f) => f.name === 'a.jpg');
  assert.equal(a.parent, dec.id);
  assert.equal(a.size, 1234);
  assert.equal(a.description, 'Dari: Ani');
  assert.equal(api.calls.create, 6);
});

test('tanpa subfolder bulan, semua masuk folder utama', async () => {
  const { up, files, filePath } = setup(false);
  await up.upload({ filePath, fileName: 'a.jpg', mimetype: 'image/jpeg', month: '2026-12' });
  const root = [...files.values()].find((f) => f.folder);
  assert.equal([...files.values()].find((f) => f.name === 'a.jpg').parent, root.id);
});

test('kalau folder dihapus dari Drive, dibuat lagi', async () => {
  const { up, files, filePath, store, api } = setup(false);
  await up.check();
  const oldId = store.getFolder('root');
  files.get(oldId).trashed = true;
  const up2 = new DriveUploader({ store, rootFolderName: "Foto Grup's WA", monthlySubfolders: false, logger: silentLogger, driveApi: api });
  await up2.upload({ filePath, fileName: 'a.jpg', mimetype: 'image/jpeg' });
  assert.notEqual(store.getFolder('root'), oldId);
});

test('mengenali error login Google', () => {
  assert.ok(isAuthError({ code: 401 }));
  assert.ok(isAuthError(new Error('invalid_grant')));
  assert.ok(!isAuthError({ code: 500, message: 'backend' }));
});
