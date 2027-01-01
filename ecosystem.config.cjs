// Linux production runs behind the local Nginx listener. Windows stays standalone.
const nginx = process.platform === "linux"
// Credentials remain in the deployment's local .env, outside Git.
module.exports = {
  apps: [{
    name: 'soulland-divine-nuxt3',
    cwd: __dirname,
    script: '.output/server/index.mjs',
    interpreter: 'node',
    node_args: ['--env-file=.env'],
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    min_uptime: '10s',
    max_restarts: 30,
    exp_backoff_restart_delay: 1000,
    max_memory_restart: '512M',
    env: {
      NODE_ENV: 'production',
      NITRO_HOST: nginx ? '127.0.0.1' : '0.0.0.0',
      NITRO_PORT: nginx ? '18081' : '8081',
      SLD_NGINX_SENDFILE: nginx ? '1' : '0',
    },
  }],
};