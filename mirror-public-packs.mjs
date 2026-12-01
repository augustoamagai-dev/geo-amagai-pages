import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const run = promisify(execFile);
const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
const editionDirectory = 'dist';
const publicEdition = new URL('https://geoamagai-publico.augustoamagai.chatgpt.site/');
const [snapshot, ...unexpected] = (await fs.readdir(editionDirectory)).filter(name => /^snapshot-[0-9a-f]{64}$/.test(name));
assert(snapshot && !unexpected.length, 'Identificação ambígua da fotografia pública');
const snapshotDirectory = path.join(editionDirectory, snapshot);
const index = JSON.parse(gunzipSync(await fs.readFile(path.join(snapshotDirectory, 'packed-index.bin'))));
assert.equal(snapshot, 'snapshot-' + index.generation);
assert.equal(index.packs.length, 64);
assert.equal(Object.keys(index.files).length, 17332);
await fs.mkdir(path.join(snapshotDirectory, 'packs'), {recursive: true});

async function mirrorPack(pack) {
  assert.match(pack.sha256, /^[0-9a-f]{64}$/);
  assert.equal(pack.file, 'packs/' + pack.sha256 + '.bin');
  assert(Number.isInteger(pack.bytes) && pack.bytes > 0 && pack.bytes <= 4 * 1024 * 1024);
  const source = new URL(snapshot + '/' + pack.file, publicEdition).href;
  const target = path.join(snapshotDirectory, pack.file);
  await run(curl, ['--fail', '--silent', '--show-error', '--location', '--retry', '2', '--connect-timeout', '15', '--max-time', '85', '--output', target, source]);
  const bytes = await fs.readFile(target);
  assert.equal(bytes.length, pack.bytes, 'Tamanho divergente');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pack.sha256, 'SHA-256 divergente');
}

let nextPack = 0;
const workers = Array.from({length: 8}, async () => {
  while (nextPack < index.packs.length) {
    const pack = index.packs[nextPack++];
    await mirrorPack(pack);
  }
});
await Promise.all(workers);
console.log('64 pacotes e 17.332 respostas da edição pública verificados por SHA-256.');
