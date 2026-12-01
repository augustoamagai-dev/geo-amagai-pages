import test from 'node:test';import assert from 'node:assert/strict';import {gzipSync} from 'node:zlib';import {createHash} from 'node:crypto';
import {createPackedLoader} from './packed-snapshot.js';
const raw=Uint8Array.from([10,11,12,13,14,15,16,17]);
function fixture({range=true,indexChange,reply,cacheBudget}={}){
 const calls=[],index={format:1,packs:[{file:'packs/0.bin',bytes:raw.length}],files:{a:[[0,0,3]],b:[[0,3,5]],split:[[0,0,2],[0,5,3]]}};indexChange?.(index);
 const fetchImpl=async (url,options={})=>{calls.push({url,range:options.headers?.Range});if(url.endsWith('packed-index.bin'))return new Response(gzipSync(JSON.stringify(index)));if(reply)return reply(url,options);if(!range)return new Response(raw);const m=/bytes=(\d+)-(\d+)/.exec(options.headers.Range),a=Number(m[1]),b=Number(m[2]);return new Response(raw.slice(a,b+1),{status:206,headers:{'Content-Range':`bytes ${a}-${b}/${raw.length}`}});};
 return {load:createPackedLoader({fetchImpl,base:'https://example.test/nested/snapshot-20261021/',cacheBudget}),calls};
}
test('recortes HTTP 206 preservam bytes, ordem e prefixo de publicação',async()=>{const {load,calls}=fixture();assert.deepEqual(new Uint8Array(await (await load('a')).arrayBuffer()),raw.slice(0,3));assert.deepEqual(new Uint8Array(await (await load('b')).arrayBuffer()),raw.slice(3));assert(calls.every(c=>c.url.startsWith('https://example.test/nested/snapshot-20261021/')));assert.equal(calls[1].range,'bytes=0-2');});
test('resposta dividida em segmentos é recomposta na ordem original',async()=>{const {load}=fixture();assert.deepEqual(new Uint8Array(await (await load('split')).arrayBuffer()),Uint8Array.from([10,11,15,16,17]));});
test('servidor HTTP 200 compartilha pacote entre consumidores e mantém só o recorte solicitado',async()=>{const {load,calls}=fixture({range:false});const results=await Promise.all([load('a'),load('b'),load('split')]);assert.equal((await results[0].arrayBuffer()).byteLength,3);assert.equal((await results[1].arrayBuffer()).byteLength,5);assert.equal(calls.filter(c=>c.range).length,1);assert.equal(calls.filter(c=>!c.range).length,1);});
test('recorte errado ou incompleto falha, sem devolver outro imóvel',async()=>{for(const response of [()=>new Response(raw.slice(0,2),{status:206,headers:{'Content-Range':'bytes 0-2/8'}}),()=>new Response(raw.slice(0,3),{status:206,headers:{'Content-Range':'bytes 1-3/8'}})]){const {load}=fixture({reply:response});await assert.rejects(load('a'),/incompleto|inválido/);}});
test('pacote 200 excedente é recusado antes de virar cache',async()=>{const {load,calls}=fixture({reply:()=>new Response(new Uint8Array(9))});await assert.rejects(load('a'),/excede/);await assert.rejects(load('a'),/excede/);assert.equal(calls.filter(c=>c.range).length,2);});
test('referências fora do índice, caminho arbitrário ou posição inválida não são consultadas',async()=>{for(const change of [i=>i.files.a=[[0,-1,3]],i=>i.packs[0].file='../outside',i=>i.files.a=[[0,0,99]]]){const {load,calls}=fixture({indexChange:change});await assert.rejects(load('a'),/inválida/);assert.equal(calls.length,1);}const {load,calls}=fixture();await assert.rejects(load('missing'),/ausente/);assert.equal(calls.length,1);});
test('falha ao buscar índice permite nova tentativa e não persiste como ausência',async()=>{let count=0;const good=fixture();const load=createPackedLoader({base:'https://example.test/',fetchImpl:async()=>{count++;if(count===1)return new Response('',{status:503});return new Response(gzipSync(JSON.stringify({format:1,packs:[],files:{}})));}});await assert.rejects(load('a'),/503/);await assert.rejects(load('a'),/ausente/);assert.equal(count,2);assert(good);});
test('LRU respeita orçamento: sem espaço o pacote é consultado novamente',async()=>{const {load,calls}=fixture({range:false,cacheBudget:0});await load('a');await load('b');assert.equal(calls.filter(c=>c.range).length,2);});
test('índice de outra geração é recusado antes de consultar pacote',async()=>{
 let calls=0;const generation='a'.repeat(64),load=createPackedLoader({base:'https://example.test/',generation,fetchImpl:async()=>{calls++;return new Response(gzipSync(JSON.stringify({format:2,generation:'b'.repeat(64),packs:[],files:{}})));}});
 await assert.rejects(load('a'),/outra geração/);assert.equal(calls,1);
});
test('pacote HTTP 200 com mesmo tamanho e conteúdo errado é recusado e não vira cache',async()=>{
 const sha256=createHash('sha256').update(raw).digest('hex'),generation='a'.repeat(64),index={format:2,generation,packs:[{file:'packs/'+sha256+'.bin',sha256,bytes:raw.length}],files:{a:[[0,0,3]]}};let packCalls=0;
 const load=createPackedLoader({base:'https://example.test/',generation,fetchImpl:async url=>{if(url.endsWith('packed-index.bin'))return new Response(gzipSync(JSON.stringify(index)));packCalls++;return new Response(Uint8Array.from(raw,x=>x+1));}});
 await assert.rejects(load('a'),/outro pacote/);await assert.rejects(load('a'),/outro pacote/);assert.equal(packCalls,2);
});
