import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, resolveGroup } from '../src/config.js';
import { tmpDir } from './helpers.js';

const groups = {
  'A@g.us': { id: 'A@g.us', subject: 'Laporan Lapangan' },
  'B@g.us': { id: 'B@g.us', subject: 'Keluarga' },
  'C@g.us': { id: 'C@g.us', subject: 'Keluarga' }
};

test('grup dicari lewat ID', () => {
  assert.equal(resolveGroup({ groupId: 'B@g.us' }, groups).subject, 'Keluarga');
  assert.throws(() => resolveGroup({ groupId: 'Z@g.us' }, groups), /tidak tergabung/);
});

test('grup dicari lewat nama (tidak peka huruf besar/kecil)', () => {
  assert.equal(resolveGroup({ groupName: 'laporan lapangan' }, groups).id, 'A@g.us');
  assert.throws(() => resolveGroup({ groupName: 'Tidak Ada' }, groups), /Tidak ada grup/);
});

test('nama grup kembar ditolak supaya tidak salah grup', () => {
  assert.throws(() => resolveGroup({ groupName: 'Keluarga' }, groups), /Ada 2 grup/);
});

test('validasi config.json', () => {
  const dir = tmpDir();
  const f = path.join(dir, 'config.json');
  assert.throws(() => loadConfig(f), /belum ada/);
  fs.writeFileSync(f, '{ "groupId": "123" }');
  assert.throws(() => loadConfig(f), /@g.us/);
  fs.writeFileSync(f, '{ }');
  assert.throws(() => loadConfig(f), /Isi groupId atau groupName/);
  fs.writeFileSync(f, '{ "groupName": "Keluarga", }');
  assert.throws(() => loadConfig(f), /tidak bisa dibaca/);
  fs.writeFileSync(f, '{ "groupName": " Laporan " }');
  const cfg = loadConfig(f);
  assert.equal(cfg.groupName, 'Laporan');
  assert.equal(cfg.monthlySubfolders, true);
});
