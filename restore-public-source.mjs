import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';

const source = path.resolve('source-input');
const expectedCommit = '4736fda5d8adafcb9badc3802cdbde83f433bd5d';
const snapshotBase = 'snapshot-20261021';
const [snapshot, ...unexpected] = fs.readdirSync('dist').filter(name => /^snapshot-[0-9a-f]{64}$/.test(name));
assert(snapshot && !unexpected.length);
const distribution = path.join('dist', snapshot);
const index = JSON.parse(gunzipSync(fs.readFileSync(path.join(distribution, 'packed-index.bin'))));
const expected = JSON.parse(fs.readFileSync(path.join(source, 'release-validation.json'))).fileHashes;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

assert.equal(index.packs.length, 64);
const packs = index.packs.map(pack => {
  assert.match(pack.sha256, /^[0-9a-f]{64}$/);
  assert.equal(pack.file, 'packs/' + pack.sha256 + '.bin');
  const bytes = fs.readFileSync(path.join(distribution, pack.file));
  assert.equal(bytes.length, pack.bytes);
  assert.equal(digest(bytes), pack.sha256);
  return bytes;
});

const names = Object.keys(index.files);
assert.equal(names.length, 17332);
assert.equal(names.length, Object.keys(expected).length);
for (const name of names) {
  assert(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(name), 'Nome inválido: ' + name);
  const bytes = Buffer.concat(index.files[name].map(([id, start, length]) => {
    const pack = packs[id];
    assert(pack && Number.isSafeInteger(start) && Number.isSafeInteger(length) && start >= 0 && length > 0 && start + length <= pack.length);
    return pack.subarray(start, start + length);
  }));
  const relative = snapshotBase + '/' + name + '.json.br';
  assert.equal(digest(bytes), expected[relative], relative);
  const file = path.join(source, 'source-assets', relative);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, bytes);
}

const git = (args, options = {}) => execFileSync('git', ['-C', source, '-c', 'core.autocrlf=false', '-c', 'core.filemode=false', ...args], options).toString().trim();
const rawCommit = fs.readFileSync('source-commit.git');
const tree = /^tree ([a-f0-9]{40})\n/.exec(rawCommit.toString('utf8'))?.[1];
assert(tree, 'Objeto commit canônico inválido');
git(['init', '-b', 'main']);
git(['add', '--all']);
assert.equal(git(['write-tree']), tree, 'Árvore recuperada diverge da origem');
const sha = git(['hash-object', '-w', '-t', 'commit', '--stdin'], {input: rawCommit});
assert.equal(sha, expectedCommit);
git(['update-ref', 'refs/heads/main', sha]);
git(['symbolic-ref', 'HEAD', 'refs/heads/main']);
git(['fsck', '--connectivity-only', '--no-dangling']);

const bundle = path.resolve('geo-amagai-pages-source.bundle');
git(['bundle', 'create', bundle, 'main', 'HEAD']);
git(['bundle', 'verify', bundle]);
const hash = createHash('sha256');
const file = fs.openSync(bundle, 'r');
try {
  const chunk = Buffer.alloc(1024 * 1024);
  for (let count; (count = fs.readSync(file, chunk)) > 0;) hash.update(chunk.subarray(0, count));
} finally {
  fs.closeSync(file);
}
fs.writeFileSync('SHA256SUMS.txt', hash.digest('hex') + '  geo-amagai-pages-source.bundle\n');
console.log(JSON.stringify({sha,tree,verifiedResponses:names.length,verifiedPacks:packs.length,bundleBytes:fs.statSync(bundle).size}));
