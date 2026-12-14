import fs from 'node:fs';

export const DEFAULT_CONFIG = {
  groupId: '',
  groupName: '',
  driveFolderName: 'Foto Grup WhatsApp',
  monthlySubfolders: true,
  includeImageDocuments: true,
  skipViewOnce: true,
  skipDuplicateImages: true,
  maxMessageAgeHours: 72,
  maxUploadAttempts: 20
};

export function loadConfig(file, { requireGroup = true } = {}) {
  if (!fs.existsSync(file)) {
    throw new Error(
      `File config.json belum ada. Salin config.example.json menjadi config.json lalu isi groupId atau groupName.`
    );
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`config.json tidak bisa dibaca (cek tanda koma dan tanda kutip): ${err.message}`);
  }
  const cfg = { ...DEFAULT_CONFIG, ...raw };
  cfg.groupId = String(cfg.groupId || '').trim();
  cfg.groupName = String(cfg.groupName || '').trim();

  if (cfg.groupId && !cfg.groupId.endsWith('@g.us')) {
    throw new Error(`groupId harus berakhiran @g.us (contoh: 120363012345678901@g.us). Jalankan "npm run list-groups" untuk melihatnya.`);
  }
  if (requireGroup && !cfg.groupId && !cfg.groupName) {
    throw new Error(`Isi groupId atau groupName di config.json. Jalankan "npm run list-groups" untuk melihat daftar grup.`);
  }
  if (!cfg.driveFolderName || typeof cfg.driveFolderName !== 'string') {
    throw new Error('driveFolderName di config.json harus berisi nama folder.');
  }
  return cfg;
}

/**
 * Cari grup sasaran dari daftar grup yang diikuti nomor bot.
 * groups: objek { [jid]: { id, subject } } dari groupFetchAllParticipating().
 */
export function resolveGroup(cfg, groups) {
  const list = Object.values(groups || {});
  if (cfg.groupId) {
    const g = list.find((x) => x.id === cfg.groupId);
    if (!g) {
      throw new Error(`Nomor bot tidak tergabung di grup ${cfg.groupId}. Pastikan nomor bot sudah dimasukkan ke grup itu.`);
    }
    return { id: g.id, subject: g.subject };
  }
  const wanted = cfg.groupName.toLowerCase();
  const matches = list.filter((x) => (x.subject || '').trim().toLowerCase() === wanted);
  if (matches.length === 0) {
    throw new Error(`Tidak ada grup bernama "${cfg.groupName}". Jalankan "npm run list-groups" dan salin nama atau ID-nya persis.`);
  }
  if (matches.length > 1) {
    const ids = matches.map((m) => m.id).join(', ');
    throw new Error(`Ada ${matches.length} grup bernama "${cfg.groupName}" (${ids}). Isi groupId agar tidak salah grup.`);
  }
  return { id: matches[0].id, subject: matches[0].subject };
}
