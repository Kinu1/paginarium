import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const origin = process.env.PAGINARIUM_TEST_ENTREGA_ORIGIN || 'http://localhost:3001';
assert.match(origin, /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);

const health = await fetch(`${origin}/api/health`);
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { status: 'ok' });
assert.equal(health.headers.get('cache-control'), 'no-store');

const site = await fetch(origin);
assert.equal(site.status, 200);
assert.match(site.headers.get('content-type'), /^text\/html/);
assert.match(site.headers.get('content-security-policy'), /connect-src 'self'/);
assert.equal(site.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
assert.equal(site.headers.get('cache-control'), 'no-store');
const html = await site.text();
const script = html.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/);
assert.ok(script, 'O HTML precisa carregar o JavaScript compilado na mesma origem.');
assert.equal((await fetch(new URL(script[1], origin))).status, 200);

const action = await fetch(`${origin}/conta/acao`);
assert.equal(action.status, 200);
assert.equal(action.headers.get('referrer-policy'), 'no-referrer');
assert.equal(action.headers.get('cache-control'), 'no-store');

const wrongOrigin = await fetch(`${origin}/api/auth/login`, {
  method: 'POST',
  headers: { Origin: 'null' },
});
assert.equal(wrongOrigin.status, 403);
assert.equal(wrongOrigin.headers.get('access-control-allow-origin'), null);

const project = process.env.PAGINARIUM_COMPOSE_PROJECT;
const target = project ? ['-p', project] : [];
const privileges = execFileSync('docker', ['compose', ...target, 'exec', '-T', 'db', 'psql',
  '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'paginarium', '-d', 'paginarium', '-c', `
    SELECT
      has_schema_privilege('paginarium_runtime', 'public', 'CREATE'),
      has_table_privilege('paginarium_runtime', 'public._prisma_migrations', 'SELECT'),
      has_table_privilege('paginarium_runtime', 'public."Book"', 'TRUNCATE'),
      has_table_privilege('paginarium_runtime', 'public."Book"', 'SELECT'),
      has_table_privilege('paginarium_runtime', 'public."AuthSession"', 'INSERT');
  `], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(privileges, 'f|f|f|t|t');
console.log('Imagem de entrega verificada: site e API na mesma origem, permissões de banco restritas.');
