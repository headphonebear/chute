// The server only allows the one inline script whose hash is in nginx.conf.
// Without this test a changed import map would work here and break online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('nginx.conf allows exactly our import map', () => {
  const [, map] = read('index.html').match(/<script type="importmap">([\s\S]*?)<\/script>/);
  const hash = createHash('sha256').update(map).digest('base64');
  assert(read('deploy/nginx.conf').includes(`'sha256-${hash}'`), `nginx.conf needs 'sha256-${hash}'`);
});

test('the start page links to the legal pages', () => {
  for (const page of ['impressum', 'datenschutz'])
    assert(read('index.html').includes(`href="https://headphonebear.de/${page}/"`), page);
});
