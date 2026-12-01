import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {brotliDecompressSync} from 'node:zlib';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source-assets');
test('API publicada agrupada equivale à versão validada: ficha, unidades, território, busca, matrícula e APPs',async()=>{
 const savedFetch=globalThis.fetch,savedLocation=globalThis.location;const calls=[];globalThis.location={origin:'http://127.0.0.1:8240'};
 globalThis.fetch=async (value,options={})=>{const u=new URL(value,location.origin);let file=u.protocol==='file:'?fileURLToPath(u):path.join(source,u.pathname.replace(/^\//,''));if(!file.startsWith(root+path.sep))throw Error('Fora do projeto');calls.push({file,range:options.headers?.Range});try{const body=fs.readFileSync(file);if(options.headers?.Range){const m=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range),a=Number(m[1]),b=Number(m[2]);return new Response(body.subarray(a,b+1),{status:206,headers:{'Content-Range':`bytes ${a}-${b}/${body.length}`}});}return new Response(body,{headers:{'Content-Type':file.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});}catch(e){if(e.code==='ENOENT')return new Response('{}',{status:404});throw e;}};
 try{
  const old=(await import('./source-assets/cloud-api.js')).cloudAPI,next=(await import('./dist/cloud-api.js')).cloudAPI;
  const queries=['/api/status','/api/map-catalog','/api/lot/16446?view=summary','/api/lot/16446?view=details','/api/lot/16446?view=territory','/api/lot/13018?view=summary','/api/lot/17493?view=details','/api/matriculas/lote/16446','/api/matriculas/unidade/88189',...['16446','01.008.0108.0019','Machado Loureiro'].map(q=>'/api/search?q='+encodeURIComponent(q)+'&tipo=todos'),'/api/search?q=88189&tipo=unidade'];
  const data=JSON.parse(brotliDecompressSync(fs.readFileSync(path.join(source,'snapshot-20261021/lots/1644.json.br'))))['16446'],box=data.bounds.join(',');
  queries.push('/api/features?layer=st_lote&bbox='+box,'/api/features?layer=st_unidade&bbox='+box);
  const catalog=JSON.parse(brotliDecompressSync(fs.readFileSync(path.join(source,'snapshot-20261021/catalog.json.br'))));
  for(const l of catalog.layers.filter(l=>/APP/.test(l.key+' '+l.title)))queries.push('/api/features?layer='+encodeURIComponent(l.key)+'&bbox='+box);
  for(const query of queries)assert.deepEqual(await next(query),await old(query),query);
  assert(calls.some(c=>c.range&&/^snapshot-[a-f0-9]{64}[\\/]packs[\\/][a-f0-9]{64}\.bin$/.test(path.relative(path.join(root,'dist'),c.file))));
  console.log(JSON.stringify({equivalentApiQueries:queries.length,apps:queries.filter(q=>q.includes('layer=APP')).length}));
 }finally{globalThis.fetch=savedFetch;globalThis.location=savedLocation;}
});
