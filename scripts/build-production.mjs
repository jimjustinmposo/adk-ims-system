import { spawnSync } from 'node:child_process'

const env = { ...process.env, CLOUDFLARE_ENV: 'production' }
for (const args of [
  ['node_modules/typescript/bin/tsc', '-b'],
  ['node_modules/vite/bin/vite.js', 'build'],
]) {
  const command = spawnSync(process.execPath, args, { stdio: 'inherit', env })
  if (command.error) throw command.error
  if (command.status !== 0) process.exit(command.status ?? 1)
}