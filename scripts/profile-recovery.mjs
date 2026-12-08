import { spawnSync } from 'node:child_process'
import { constants } from 'node:fs'
import { mkdir, open, readFile, realpath, stat, unlink } from 'node:fs/promises'
import path from 'node:path'

const [action, database, archiveName, ...extra] = process.argv.slice(2)
const sources = new Set(['gradpath_local', 'gradpath_local_test'])
const archivePattern = /^[a-z0-9][a-z0-9_-]{0,47}\.dump$/
const recoveryPattern = /^gradpath_recovery_[a-z0-9][a-z0-9_]{0,42}$/

async function run() {
  if (extra.length || !archivePattern.test(archiveName ?? '') ||
      !((action === 'backup' && sources.has(database)) ||
        (action === 'restore' && recoveryPattern.test(database ?? '')))) {
    throw Error('Use backup <gradpath_local|gradpath_local_test> <name.dump> or restore <gradpath_recovery_name> <name.dump>.')
  }

  const root = path.resolve('.local-postgres')
  const backups = path.join(root, 'backups')
  const archive = path.join(backups, archiveName)
  const port = Number(process.env.LOCAL_POSTGRES_PORT || 55438)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw Error('Use the local cluster port between 1024 and 65535.')
  }

  const cluster = await realpath(path.join(root, 'data'))
  const password = (await readFile(path.join(root, 'password'), 'utf8')).trim()
  if (!/^[0-9a-f]{48}$/.test(password)) throw Error('Expected a cluster initialized by db:local:init.')

  const bin = process.env.POSTGRES_BIN
  const connection = ['--host=127.0.0.1', `--port=${port}`, '--username=gradpath_local', '--no-password']
  function postgres(command, args, stdio = ['ignore', 'pipe', 'ignore']) {
    const result = spawnSync(bin ? path.join(path.resolve(bin), command) : command, args, {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, PGPASSWORD: password, PGPASSFILE: '/dev/null', PGCONNECT_TIMEOUT: '5' },
      stdio,
    })
    if (result.status !== 0) throw Error(`${command} failed. Check that the local cluster is running and the archive is valid.`)
    return result.stdout?.trim()
  }

  const sql = (name, statement) => postgres('psql', [
    ...connection, '--no-psqlrc', '--tuples-only', '--no-align', '--set=ON_ERROR_STOP=1',
    `--dbname=${name}`, `--command=${statement}`,
  ])
  if (await realpath(sql('postgres', 'SHOW data_directory')) !== cluster) {
    throw Error('The port does not belong to this checkout’s local PostgreSQL cluster.')
  }

  await mkdir(backups, { recursive: true, mode: 0o700 })
  if (await realpath(backups) !== path.join(await realpath(root), 'backups') ||
      (await stat(backups)).mode & 0o077) {
    throw Error('The backup directory must be private and inside the local cluster directory.')
  }

  if (action === 'backup') {
    const file = await open(archive, 'wx', 0o600)
    try {
      postgres('pg_dump', [
        ...connection, `--dbname=${database}`, '--format=custom', '--no-owner', '--no-privileges',
        '--exclude-table-data=public.student_sessions',
      ], ['ignore', file.fd, 'ignore'])
    } catch (error) {
      await unlink(archive)
      throw error
    } finally {
      await file.close()
    }
    console.log(`Backup created in .local-postgres/backups/${archiveName}.`)
    return
  }

  async function readArchive(args) {
    const file = await open(archive, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const info = await file.stat()
      if (!info.isFile() || info.mode & 0o077) throw Error('Expected a private, regular backup file.')
      postgres('pg_restore', args, [file.fd, 'ignore', 'ignore'])
    } finally {
      await file.close()
    }
  }

  await readArchive(['--list'])
  // Name validation above permits only lowercase ASCII identifiers short enough for PostgreSQL.
  // CREATE DATABASE refuses an existing target, including a concurrently created one.
  sql('postgres', `CREATE DATABASE "${database}" TEMPLATE template0`)
  try {
    await readArchive([
      ...connection, `--dbname=${database}`, '--single-transaction', '--exit-on-error',
      '--no-owner', '--no-privileges',
    ])
  } catch {
    throw Error(`Restore failed. Do not use ${database}. Inspect the private archive and retry with a fresh recovery name.`)
  }
  console.log(`Restored into ${database}. Runtime grants must be configured separately.`)
}

try {
  await run()
} catch (error) {
  console.error(error.code ? `Recovery command failed (${error.code}). Check local setup, archive, and file permissions.` : error.message)
  process.exitCode = 1
}
