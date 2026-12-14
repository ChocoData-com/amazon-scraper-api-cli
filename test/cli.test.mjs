// End-to-end tests: run the built CLI against a local fake API (ASA_BASE_URL)
// and check the request it sends. No network or real API key needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../dist/index.js', import.meta.url));
let server;
let baseUrl;
let last;
let reply = { status: 200, body: { ok: true } };

before(async () => {
  server = createServer((req, res) => {
    last = new URL(req.url, 'http://local');
    res.writeHead(reply.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

function run(...cliArgs) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [CLI, ...cliArgs],
      { env: { ...process.env, ASA_API_KEY: 'asa_test_key', ASA_BASE_URL: baseUrl } },
      (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })
    );
  });
}

test('product --zip sends zip_code', async () => {
  reply = { status: 200, body: { asin: 'B09HN3Q81F' } };
  const r = await run('product', 'B09HN3Q81F', '--zip', '10001');
  assert.equal(r.code, 0);
  assert.equal(last.pathname, '/api/v1/amazon/product');
  assert.equal(last.searchParams.get('zip_code'), '10001');
  assert.equal(last.searchParams.get('api_key'), 'asa_test_key');
  assert.equal(JSON.parse(r.stdout).asin, 'B09HN3Q81F');
});

test('search --zip-code sends zip_code', async () => {
  const r = await run('search', 'usb c cable', '--domain', 'co.uk', '--zip-code', 'SW1A 1AA');
  assert.equal(r.code, 0);
  assert.equal(last.pathname, '/api/v1/amazon/search');
  assert.equal(last.searchParams.get('zip_code'), 'SW1A 1AA');
});

test('offers with all flags', async () => {
  const r = await run('offers', 'B09HN3Q81F', '--domain', 'de', '--all-pages', '--max-pages', '2',
    '--condition', 'new', '--prime-only', '--zip', '10115');
  assert.equal(r.code, 0);
  const q = last.searchParams;
  assert.equal(last.pathname, '/api/v1/amazon/offers');
  assert.equal(q.get('query'), 'B09HN3Q81F');
  assert.equal(q.get('domain'), 'de');
  assert.equal(q.get('all_pages'), 'true');
  assert.equal(q.get('max_pages'), '2');
  assert.equal(q.get('condition'), 'new');
  assert.equal(q.get('prime_only'), 'true');
  assert.equal(q.get('zip_code'), '10115');
  assert.equal(q.has('page'), false);
});

test('offers without flags sends only query and domain', async () => {
  await run('offers', 'B09HN3Q81F');
  assert.deepEqual([...last.searchParams.keys()].sort(), ['api_key', 'domain', 'query']);
});

test('bestsellers sends list, category and page', async () => {
  const r = await run('bestsellers', '--list', 'new_releases', '--category', '281407', '--page', '2');
  assert.equal(r.code, 0);
  assert.equal(last.pathname, '/api/v1/amazon/bestsellers');
  assert.equal(last.searchParams.get('list'), 'new_releases');
  assert.equal(last.searchParams.get('category'), '281407');
  assert.equal(last.searchParams.get('page'), '2');
});

test('categories hits /bestsellers/categories', async () => {
  const r = await run('categories', '--domain', 'de', '--category', 'ce-de');
  assert.equal(r.code, 0);
  assert.equal(last.pathname, '/api/v1/amazon/bestsellers/categories');
  assert.equal(last.searchParams.get('domain'), 'de');
  assert.equal(last.searchParams.get('category'), 'ce-de');
});

test('API error exits 1 with the code on stderr', async () => {
  reply = { status: 502, body: { error: 'location_unavailable', retryable: true } };
  const r = await run('offers', 'B09HN3Q81F', '--zip', '10001');
  assert.equal(r.code, 1);
  assert.match(r.stderr, /HTTP 502: location_unavailable/);
  reply = { status: 200, body: { ok: true } };
});
