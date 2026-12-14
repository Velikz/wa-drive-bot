import fs from 'node:fs';
import path from 'node:path';

// Logger sederhana: tulis ke layar dan ke file logs/bot.log.
// File log diputar (diganti nama jadi bot.log.1) saat lebih dari 5 MB.
const MAX_LOG_BYTES = 5 * 1024 * 1024;

export function createLogger(logFile) {
  if (logFile) fs.mkdirSync(path.dirname(logFile), { recursive: true });

  function rotateIfNeeded() {
    try {
      if (fs.statSync(logFile).size > MAX_LOG_BYTES) {
        fs.renameSync(logFile, logFile + '.1');
      }
    } catch {
      /* file belum ada */
    }
  }

  function write(level, msg, extra) {
    const ts = new Date().toISOString();
    let line = `${ts} [${level}] ${msg}`;
    if (extra !== undefined) {
      line += ' ' + (extra instanceof Error ? extra.stack || extra.message : JSON.stringify(extra));
    }
    const out = level === 'ERROR' || level === 'WARN' ? console.error : console.log;
    out(line);
    if (logFile) {
      rotateIfNeeded();
      try {
        fs.appendFileSync(logFile, line + '\n');
      } catch {
        /* jangan sampai bot mati karena log gagal ditulis */
      }
    }
  }

  return {
    info: (m, e) => write('INFO', m, e),
    warn: (m, e) => write('WARN', m, e),
    error: (m, e) => write('ERROR', m, e)
  };
}
