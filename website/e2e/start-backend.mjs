/**
 * Starts an isolated Django backend for end-to-end tests:
 * fresh SQLite database + media folders under e2e/.state, seeded content,
 * and two test accounts (super admin + editor). Never touches backend/db.sqlite3.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const backend = resolve(here, '../../backend')
const state = join(here, '.state')
rmSync(state, { recursive: true, force: true })
mkdirSync(state, { recursive: true })

const python = [join(backend, '.venv/Scripts/python.exe'), join(backend, '.venv/bin/python')].find(existsSync) ?? 'python3'
export const E2E = {
  admin: { email: 'e2e-admin@example.com', password: 'E2e-Super-Admin-Pass-1' },
  editor: { email: 'e2e-editor@example.com', password: 'E2e-Editor-Pass-1' },
}
const env = {
  ...process.env,
  DJANGO_ENV: 'development',
  DJANGO_DEBUG: 'true',
  SQLITE_PATH: join(state, 'e2e.sqlite3'),
  MEDIA_ROOT: join(state, 'media'),
  PRIVATE_MEDIA_ROOT: join(state, 'private'),
  SITE_URL: 'http://localhost:5174',
  DJANGO_CSRF_TRUSTED_ORIGINS: 'http://localhost:5174,http://127.0.0.1:5174',
  THROTTLE_SUBMISSIONS: '1000/hour',
  THROTTLE_LOGIN: '1000/hour',
  THROTTLE_CLIENT_LOGIN: '1000/hour',
  THROTTLE_CLIENT_INVITATION: '1000/hour',
  // The responsive matrix loads every public route at six widths from one IP.
  THROTTLE_ANON: '100000/hour',
}
const run = (...args) => execFileSync(python, ['manage.py', ...args], { cwd: backend, env, stdio: 'inherit' })
run('migrate', '--noinput', '-v', '0')
run('seed_site')
execFileSync(python, ['manage.py', 'create_admin', '--email', E2E.admin.email, '--no-input'], { cwd: backend, env: { ...env, DJANGO_ADMIN_PASSWORD: E2E.admin.password }, stdio: 'inherit' })
execFileSync(python, ['manage.py', 'create_admin', '--email', E2E.editor.email, '--role', 'EDITOR', '--no-input'], { cwd: backend, env: { ...env, DJANGO_ADMIN_PASSWORD: E2E.editor.password }, stdio: 'inherit' })

const server = spawn(python, ['manage.py', 'runserver', '127.0.0.1:8001', '--noreload'], { cwd: backend, env, stdio: 'inherit' })
const stop = () => server.kill()
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
process.on('exit', stop)
