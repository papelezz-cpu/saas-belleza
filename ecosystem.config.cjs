module.exports = {
  apps: [
    {
      name: 'belleza',
      script: 'node_modules/next/dist/bin/next',
      args: 'start',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
    {
      name: 'tunel-belleza',
      script: 'tailscale',
      args: 'funnel 3000',
      interpreter: 'none',
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
    },
  ],
}
