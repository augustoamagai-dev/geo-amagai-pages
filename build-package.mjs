import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

export const SOURCE_SNAPSHOT='snapshot-20261021';
const hash=body=>createHash('sha256').update(body).digest('hex');
const relative=(root,file)=>path.relative(root,file).split(path.sep).join('/');

function adaptPagesAssets(stage){
 for(const [file,prefix] of [['index.html','./'],['v2/index.html','../']]){
  const location=path.join(stage,file);
  const html=fs.readFileSync(location,'utf8');
  fs.writeFileSync(location,html.replace(/((?:href|src)=["'])\/(vendor|v2)\//g,(_match,attribute,folder)=>attribute+prefix+folder+'/'));
 }

 const workerPath=path.join(stage,'task-worker.js');
 const worker=fs.readFileSync(workerPath,'utf8');
 const wasmURL='new URL("/vendor/brotli/brotli_wasm_bg.wasm",location.origin)';
 assert(worker.includes(wasmURL),'Caminho original do decodificador Brotli mudou');
 fs.writeFileSync(workerPath,worker.replace(wasmURL,'new URL("./vendor/brotli/brotli_wasm_bg.wasm",import.meta.url)'));

 const helpPath=path.join(stage,'v2/google-satellite-help.html');
 const help=fs.readFileSync(helpPath,'utf8');
 const previousHost='https://geoamagai-publico.augustoamagai.chatgpt.site';
 fs.writeFileSync(helpPath,help
  .replace(previousHost+'/?lote=16446','../index.html?lote=16446')
  .replace('adicione exatamente:<br><code>'+previousHost+'/*</code>','adicione o domínio do site. No GitHub Pages, use <code>https://SEU-USUARIO.github.io/*</code>')
  .replace('na aplicação local','no GEOAMAGAI'));
 fs.writeFileSync(path.join(stage,'.nojekyll'),'');
}

function regularFiles(directory){
 const result=[];
 for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);
  assert(!entry.isSymbolicLink(),'Links não entram no pacote: '+file);
  if(entry.isDirectory())result.push(...regularFiles(file));
  else {assert(entry.isFile(),'Entrada de publicação inválida: '+file);result.push(file);}
 }
 return result.sort();
}

export function verifySnapshotInputs(source,expected,snapshotName=SOURCE_SNAPSHOT){
 assert(expected?.fileHashes&&typeof expected.fileHashes==='object','Manifesto de origem ausente');
 const prefix=snapshotName+'/',files=regularFiles(path.join(source,snapshotName));
 const actual=files.map(file=>relative(source,file));
 assert(actual.every(name=>name.endsWith('.json.br')),'Arquivo inesperado na fotografia');
 const required=Object.keys(expected.fileHashes).filter(name=>name.startsWith(prefix)).sort();
 assert(required.length>0,'Fotografia ausente do manifesto esperado');
 assert.deepEqual(actual,required,'Conjunto de respostas diferente do manifesto: arquivos ausentes ou extras');
 const manifest=[];
 for(const file of files){const name=relative(source,file),sha256=hash(fs.readFileSync(file));assert.equal(sha256,expected.fileHashes[name],'Resposta alterada: '+name);manifest.push([name,sha256]);}
 return {files,generation:hash(JSON.stringify(manifest))};
}

export function expandedFootprint(directory){
 let count=0,bytes=0,tarEstimate=10240;
 function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);assert(!entry.isSymbolicLink());if(entry.isDirectory()){tarEstimate+=512;walk(file);}else{assert(entry.isFile());const size=fs.statSync(file).size;count++;bytes+=size;tarEstimate+=512+Math.ceil(size/512)*512;}}}
 walk(directory);return {outputFiles:count,outputBytes:bytes,estimatedExpandedTarBytes:tarEstimate};
}

export function buildPackedSite({root=path.dirname(fileURLToPath(import.meta.url)),maxExpandedBytes=1_000_000_000,packLimit=4*1024*1024}={}){
 root=fs.realpathSync(root);
 const source=path.join(root,'source-assets'),runtime=path.join(root,'.build-runtime');
 assert(Number.isSafeInteger(packLimit)&&packLimit>0&&packLimit<=4*1024*1024);
 // Verify the exact data set before creating or replacing any public output.
 const expected=JSON.parse(fs.readFileSync(path.join(root,'release-validation.json')));
 const {files,generation}=verifySnapshotInputs(source,expected);
 const snapshotName='snapshot-'+generation;
 fs.mkdirSync(runtime,{recursive:true});
 const stage=fs.mkdtempSync(path.join(runtime,'packed-build-')),snapshot=path.join(stage,snapshotName);
 for(const entry of fs.readdirSync(source))if(entry!==SOURCE_SNAPSHOT&&entry!=='_headers')fs.cpSync(path.join(source,entry),path.join(stage,entry),{recursive:true});
 fs.mkdirSync(path.join(snapshot,'packs'),{recursive:true});
 const index={format:2,generation,packs:[],files:{}},lengths=new Map();
 let parts=[],partNames=[],size=0,verified=0;
 function flush(){
  if(!parts.length)return;
  const id=index.packs.length,body=Buffer.concat(parts),sha256=hash(body),name='packs/'+sha256+'.bin';
  fs.writeFileSync(path.join(snapshot,name),body);
  const stored=fs.readFileSync(path.join(snapshot,name));assert.equal(hash(stored),sha256);
  let offset=0;for(let i=0;i<parts.length;i++){assert(stored.subarray(offset,offset+parts[i].length).equals(parts[i]));(index.files[partNames[i]]??=[]).push([id,offset,parts[i].length]);offset+=parts[i].length;verified++;}
  index.packs.push({file:name,bytes:body.length,sha256});parts=[];partNames=[];size=0;
 }
 for(const file of files){
  const name=relative(source,file),body=fs.readFileSync(file);assert.equal(hash(body),expected.fileHashes[name],name);
  const key=relative(path.join(source,SOURCE_SNAPSHOT),file).slice(0,-8);lengths.set(key,body.length);
  for(let offset=0;offset<body.length;){if(size===packLimit)flush();const n=Math.min(packLimit-size,body.length-offset);parts.push(body.subarray(offset,offset+n));partNames.push(key);size+=n;offset+=n;}
 }
 flush();assert.equal(Object.keys(index.files).length,files.length);
 for(const [key,length]of lengths)assert.equal(index.files[key].reduce((sum,e)=>sum+e[2],0),length,key);
 fs.writeFileSync(path.join(snapshot,'packed-index.bin'),gzipSync(Buffer.from(JSON.stringify(index)),{level:9}));
 const loader=fs.readFileSync(path.join(root,'packed-snapshot.js'),'utf8');
 assert.equal((loader.match(/const DEFAULT_BASE=/g)||[]).length,1);assert.equal((loader.match(/const DEFAULT_GENERATION=/g)||[]).length,1);
 fs.writeFileSync(path.join(stage,'packed-snapshot.js'),loader.replace(/const DEFAULT_BASE=[^;]+;/,"const DEFAULT_BASE='./"+snapshotName+"/';").replace(/const DEFAULT_GENERATION=[^;]+;/,'const DEFAULT_GENERATION='+JSON.stringify(generation)+';'));
 const original=fs.readFileSync(path.join(stage,'cloud-api.js'),'utf8'),pattern=/fetch\("\/snapshot-20261021\/"\+(\w+)\+"\.json\.br"\)/g;
 assert.equal([...original.matchAll(pattern)].length,1,'Transporte da API mudou; revisar integração antes de publicar');
 fs.writeFileSync(path.join(stage,'cloud-api.js'),"import {fetchPackedSnapshot} from './packed-snapshot.js';\n"+original.replace(pattern,'fetchPackedSnapshot($1)'));
 adaptPagesAssets(stage);
 const footprint=expandedFootprint(stage);
 assert(footprint.estimatedExpandedTarBytes<maxExpandedBytes,'Pacote expandido não cabe no GitHub Pages; saída anterior preservada');
 // Promotion is the final step. A failed validation keeps the old dist intact.
 const output=path.join(root,'dist');let previous=null;
 assert.equal(path.dirname(output),root);
 if(fs.existsSync(output)){assert(!fs.lstatSync(output).isSymbolicLink());assert(fs.realpathSync(output).startsWith(root+path.sep));previous=path.join(runtime,'prior-dist-'+Date.now());fs.renameSync(output,previous);}
 try{fs.renameSync(stage,output);}catch(error){if(previous&&!fs.existsSync(output))fs.renameSync(previous,output);throw error;}
 const report={passed:true,generation,snapshotDirectory:snapshotName,sourceResponses:files.length,verifiedByteIdenticalResponses:files.length,verifiedStorageSegments:verified,packs:index.packs.length,...footprint,remainingExpandedBytes:maxExpandedBytes-footprint.estimatedExpandedTarBytes,adaptation:'Respostas Brotli preservadas byte a byte; caminhos por conteúdo e geração; validação completa antes da promoção.'};
 fs.writeFileSync(path.join(root,'packed-validation.json'),JSON.stringify(report,null,2));return report;
}
