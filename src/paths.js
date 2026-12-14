import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Semua path dihitung dari folder proyek, jadi bot bisa dijalankan dari folder mana pun.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PATHS = {
  config: path.join(ROOT, 'config.json'),
  credentials: path.join(ROOT, 'credentials.json'),
  token: path.join(ROOT, 'token.json'),
  dataDir: path.join(ROOT, 'data'),
  waAuthDir: path.join(ROOT, 'data', 'wa-auth'),
  state: path.join(ROOT, 'data', 'state.json'),
  pendingDir: path.join(ROOT, 'data', 'pending'),
  logDir: path.join(ROOT, 'logs'),
  logFile: path.join(ROOT, 'logs', 'bot.log')
};
