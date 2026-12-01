import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {buildPackedSite,SOURCE_SNAPSHOT,verifySnapshotInputs} from './build-package.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'geo-packed-build-'));
 t.after(()=>{const resolved=fs.realpathSync(root);assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));assert(path.basename(resolved).startsWith('geo-packed-build-'));fs.rmSync(resolved,{recursive:true});});
 const put=(name,body)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,body);};
 const data={'catalog':Buffer.from('catalog-byte-original'),'lots/1644':Buffer.from('lot-byte-original')};
 const expected={fileHashes:{}};
 for(const [key,body]of Object.entries(data)){const name=SOURCE_SNAPSHOT+'/'+key+'.json.br';put('source-assets/'+name,body);expected.fileHashes[name]=hash(body);}
 put('release-validation.json',JSON.stringify(expected));
 const html='<script src="/vendor/leaflet.js"></script><a href="/v2/index.html">GEOAMAGAI</a>';
 put('source-assets/index.html',html);
 put('source-assets/v2/index.html',html);
 put('source-assets/v2/google-satellite-help.html','<a href="https://geoamagai-publico.augustoamagai.chatgpt.site/?lote=16446">na aplicação local</a>');
 put('source-assets/task-worker.js','const wasm=new URL("/vendor/brotli/brotli_wasm_bg.wasm",location.origin);');
 put('source-assets/_headers','/'+SOURCE_SNAPSHOT+'/*\n  Cache-Control: public, max-age=31536000, immutable\n');
 put('source-assets/cloud-api.js','export const load=n=>fetch("/snapshot-20261021/"+n+".json.br");');
 put('packed-snapshot.js',fs.readFileSync(new URL('./packed-snapshot.js',import.meta.url)));
 put('dist/previous.txt','previous-output');put('packed-validation.json','previous-report');
 return {root,put,data,expected};
}

test('build recusa bucket faltante, extra e bytes alterados antes de tocar dist',t=>{
 for(const kind of ['missing','extra','changed']){const f=fixture(t),file=path.join(f.root,'source-assets',SOURCE_SNAPSHOT,'lots/1644.json.br');if(kind==='missing')fs.unlinkSync(file);else if(kind==='extra')f.put('source-assets/'+SOURCE_SNAPSHOT+'/unexpected.json.br','extra');else fs.writeFileSync(file,'changed');assert.throws(()=>buildPackedSite({root:f.root}),/Conjunto|alterada/);assert.equal(fs.readFileSync(path.join(f.root,'dist/previous.txt'),'utf8'),'previous-output');assert.equal(fs.readFileSync(path.join(f.root,'packed-validation.json'),'utf8'),'previous-report');}
});

test('build valida limite em staging e conserva saída e relatório anteriores',t=>{
 const f=fixture(t);assert.throws(()=>buildPackedSite({root:f.root,maxExpandedBytes:10240}),/não cabe/);
 assert.equal(fs.readFileSync(path.join(f.root,'dist/previous.txt'),'utf8'),'previous-output');assert.equal(fs.readFileSync(path.join(f.root,'packed-validation.json'),'utf8'),'previous-report');
});

test('geração e nomes por conteúdo preservam cada resposta e mantêm backup da saída anterior',t=>{
 const f=fixture(t),report=buildPackedSite({root:f.root,packLimit:16});assert.equal(report.sourceResponses,2);assert.equal(report.verifiedByteIdenticalResponses,2);
 const snapshot=path.join(f.root,'dist',report.snapshotDirectory),index=JSON.parse(gunzipSync(fs.readFileSync(path.join(snapshot,'packed-index.bin'))));assert.equal(index.generation,report.generation);assert.equal(index.format,2);
 for(const [key,original]of Object.entries(f.data)){const parts=index.files[key].map(([id,start,length])=>{const pack=index.packs[id],bytes=fs.readFileSync(path.join(snapshot,pack.file));assert.equal(pack.file,'packs/'+hash(bytes)+'.bin');return bytes.subarray(start,start+length);});assert.deepEqual(Buffer.concat(parts),original);}
 assert(fs.readFileSync(path.join(f.root,'dist/packed-snapshot.js'),'utf8').includes("'./"+report.snapshotDirectory+"/'"));
 const previous=fs.readdirSync(path.join(f.root,'.build-runtime')).filter(n=>n.startsWith('prior-dist-'));assert.equal(previous.length,1);assert.equal(fs.readFileSync(path.join(f.root,'.build-runtime',previous[0],'previous.txt'),'utf8'),'previous-output');
 const before=report.generation;f.put('source-assets/'+SOURCE_SNAPSHOT+'/catalog.json.br','new-source');f.expected.fileHashes[SOURCE_SNAPSHOT+'/catalog.json.br']=hash('new-source');const after=verifySnapshotInputs(path.join(f.root,'source-assets'),f.expected);assert.notEqual(after.generation,before);
});

test('mudança do transporte exige revisão explícita antes de promover saída',t=>{
 const f=fixture(t);f.put('source-assets/cloud-api.js','export const load=()=>{};');assert.throws(()=>buildPackedSite({root:f.root}),/Transporte da API mudou/);assert.equal(fs.readFileSync(path.join(f.root,'dist/previous.txt'),'utf8'),'previous-output');
});

test('páginas e decodificador funcionam sob a subpasta do repositório',t=>{
 const f=fixture(t);
 buildPackedSite({root:f.root});
 const read=file=>fs.readFileSync(path.join(f.root,'dist',file),'utf8');
 assert.match(read('index.html'),/src="\.\/vendor\/leaflet\.js"/);
 assert.match(read('v2/index.html'),/src="\.\.\/vendor\/leaflet\.js"/);
 assert.match(read('v2/index.html'),/href="\.\.\/v2\/index\.html"/);
 assert.match(read('task-worker.js'),/new URL\("\.\/vendor\/brotli\/brotli_wasm_bg\.wasm",import\.meta\.url\)/);
 assert.match(read('v2/google-satellite-help.html'),/href="\.\.\/index\.html\?lote=16446"/);
 assert(fs.existsSync(path.join(f.root,'dist/.nojekyll')));
 assert(!fs.existsSync(path.join(f.root,'dist/_headers')));
});
