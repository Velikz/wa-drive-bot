import path from 'node:path';
import { PATHS } from './paths.js';
import { createLogger } from './logger.js';
import { loadConfig, resolveGroup } from './config.js';
import { StateStore } from './store.js';
import { loadAuthorizedClient, DriveUploader } from './drive.js';
import { UploadQueue } from './queue.js';
import { createMessageHandler } from './handler.js';
import { startWhatsApp, makeDownloader } from './whatsapp.js';

const logger = createLogger(PATHS.logFile);
const listMode = process.argv.includes('--list-groups');

function fatal(message, err) {
  logger.error(message, err);
  process.exit(1);
}

async function listGroups() {
  logger.info('Mode daftar grup. Menyambung ke WhatsApp...');
  const wa = await startWhatsApp({
    authDir: PATHS.waAuthDir,
    logger,
    onLoggedOut: () => process.exit(1),
    onOpen: async (sock) => {
      const groups = Object.values(await sock.groupFetchAllParticipating());
      groups.sort((a, b) => (a.subject || '').localeCompare(b.subject || ''));
      console.log('\nGrup yang diikuti nomor ini:\n');
      for (const g of groups) {
        console.log(`  ${g.subject}\n    groupId: ${g.id}\n`);
      }
      if (!groups.length) console.log('  (belum ada grup)\n');
      console.log('Salin groupId grup yang diinginkan ke config.json.\n');
      // beri waktu sesi tersimpan sebelum keluar
      setTimeout(() => {
        wa.stop();
        process.exit(0);
      }, 3000);
    }
  });
}

async function main() {
  let cfg;
  try {
    cfg = loadConfig(PATHS.config);
  } catch (err) {
    return fatal(err.message);
  }

  const store = new StateStore(PATHS.state);

  let uploader;
  try {
    const auth = loadAuthorizedClient(PATHS.credentials, PATHS.token, logger);
    uploader = new DriveUploader({
      auth,
      store,
      rootFolderName: cfg.driveFolderName,
      monthlySubfolders: cfg.monthlySubfolders,
      logger
    });
    await uploader.check();
    logger.info(`Google Drive siap. Folder tujuan: "${cfg.driveFolderName}"`);
  } catch (err) {
    return fatal(`Google Drive belum siap: ${err.message}`);
  }

  const queue = new UploadQueue({
    dir: PATHS.pendingDir,
    failedDir: path.join(PATHS.dataDir, 'failed'),
    uploader,
    store,
    logger,
    maxAttempts: cfg.maxUploadAttempts
  });
  queue.start();

  let targetGroupId = null;
  let wa;
  const handle = createMessageHandler({
    cfg,
    getTargetGroupId: () => targetGroupId,
    store,
    queue,
    download: makeDownloader(() => wa.sock, logger),
    logger
  });

  wa = await startWhatsApp({
    authDir: PATHS.waAuthDir,
    logger,
    onLoggedOut: () => {
      queue.stop();
      process.exit(1);
    },
    onOpen: async (sock) => {
      const groups = await sock.groupFetchAllParticipating();
      let g;
      try {
        g = resolveGroup(cfg, groups);
      } catch (err) {
        err.fatal = true;
        throw err;
      }
      targetGroupId = g.id;
      logger.info(`Memantau grup "${g.subject}" (${g.id}). Foto dari grup lain diabaikan.`);
    },
    onMessage: (msg) => handle(msg)
  });

  const shutdown = () => {
    logger.info('Bot dimatikan.');
    queue.stop();
    wa.stop();
    setTimeout(() => process.exit(0), 500);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('unhandledRejection', (err) => logger.error('Error tak tertangani', err));

if (listMode) {
  listGroups().catch((e) => fatal('Gagal', e));
} else {
  main().catch((e) => fatal('Gagal menjalankan bot', e));
}
