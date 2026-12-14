// Konfigurasi pm2: jalankan dengan `pm2 start ecosystem.config.cjs`
module.exports = {
  apps: [
    {
      name: 'wa-drive-bot',
      script: 'src/index.js',
      cwd: __dirname,
      autorestart: true,
      restart_delay: 10000,
      max_memory_restart: '500M',
      time: true
    }
  ]
};
