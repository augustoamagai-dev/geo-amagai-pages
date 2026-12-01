// Physical storage only: the caller receives the original Brotli response bytes.
const DEFAULT_BASE='./snapshot-0a9e601adb9fab5a312f64e6730343d9d683033eff7b87f1af738706ce734ec0/';
const DEFAULT_GENERATION="0a9e601adb9fab5a312f64e6730343d9d683033eff7b87f1af738706ce734ec0";
export function createPackedLoader({fetchImpl=globalThis.fetch,base=new URL(DEFAULT_BASE,import.meta.url),generation=DEFAULT_GENERATION,cacheBudget=12*1024*1024}={}){
 let indexPromise;const cache=new Map(),probes=new Map(),ranges=new Set();let cachedBytes=0;
 const url=name=>new URL(name,base).href;
 async function bounded(response,limit){
  const declared=Number(response.headers.get('content-length'));
  if(declared>limit)throw Error('Arquivo publicado excede o tamanho esperado.');
  const reader=response.body?.getReader();if(!reader)throw Error('Resposta publicada sem conteúdo.');
  const parts=[];let size=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('Arquivo publicado excede o tamanho esperado.');}parts.push(value);}}
  finally{reader.releaseLock();}
  const result=new Uint8Array(size);let offset=0;for(const p of parts){result.set(p,offset);offset+=p.length;}return result;
 }
 async function loadIndex(){
  const r=await fetchImpl(url('packed-index.bin'));if(!r.ok)throw Error('Índice publicado indisponível (HTTP '+r.status+').');
  let bytes=await bounded(r,2*1024*1024);
  if(bytes[0]===31&&bytes[1]===139){
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   bytes=await bounded(new Response(stream),4*1024*1024);
  }
  const index=JSON.parse(new TextDecoder().decode(bytes));
  if(![1,2].includes(index.format)||!Array.isArray(index.packs)||!index.files||typeof index.files!=='object')throw Error('Índice publicado inválido.');
  if(generation&&(index.format!==2||index.generation!==generation))throw Error('Índice de outra geração; recarregue a publicação.');
  if(index.format===2&&!/^[a-f0-9]{64}$/.test(index.generation||''))throw Error('Geração publicada inválida.');
  return index;
 }
 function getIndex(){if(!indexPromise){const p=loadIndex();indexPromise=p;p.catch(()=>{if(indexPromise===p)indexPromise=undefined;});}return indexPromise;}
 function cached(id){const b=cache.get(id);if(b){cache.delete(id);cache.set(id,b);}return b;}
 function remember(id,body){if(cache.has(id)){cachedBytes-=cache.get(id).length;cache.delete(id);}if(body.length>cacheBudget)return;cache.set(id,body);cachedBytes+=body.length;while(cachedBytes>cacheBudget){const key=cache.keys().next().value;cachedBytes-=cache.get(key).length;cache.delete(key);}}
 async function request(id,pack,start,length){
  const end=start+length-1,r=await fetchImpl(url(pack.file),{headers:{Range:'bytes='+start+'-'+end}});
  if(r.status===206){
   const m=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('content-range')||'');
   if(!m||Number(m[1])!==start||Number(m[2])!==end||Number(m[3])!==pack.bytes)throw Error('Recorte publicado inválido.');
   const bytes=await bounded(r,length);if(bytes.length!==length)throw Error('Recorte publicado incompleto.');ranges.add(id);return {bytes,start,length};
  }
  if(r.status!==200)throw Error('Dados publicados indisponíveis (HTTP '+r.status+').');
  const full=await bounded(r,pack.bytes);if(full.length!==pack.bytes)throw Error('Pacote publicado incompleto.');
  if(pack.sha256){const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',full)),actual=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');if(actual!==pack.sha256)throw Error('Conteúdo de outro pacote; recarregue a publicação.');}
  remember(id,full);return {full,start,length};
 }
 async function segment(entry,index){
  if(!Array.isArray(entry)||entry.length!==3||!entry.every(Number.isSafeInteger))throw Error('Referência publicada inválida.');
  const [id,start,length]=entry,pack=index.packs[id];
  const validPath=index.format===2?/^packs\/[a-f0-9]{64}\.bin$/.test(pack?.file||'')&&pack.file==='packs/'+pack.sha256+'.bin':/^packs\/\d+\.bin$/.test(pack?.file||'');
  if(!pack||!validPath||!Number.isSafeInteger(pack.bytes)||pack.bytes<=0||pack.bytes>4*1024*1024||start<0||length<=0||start+length>pack.bytes)throw Error('Referência publicada inválida.');
  let full=cached(id),bytes;
  if(full)bytes=full.slice(start,start+length);
  else if(!ranges.has(id)){
   let pending=probes.get(id);
   if(!pending){pending=request(id,pack,start,length);probes.set(id,pending);pending.finally(()=>{if(probes.get(id)===pending)probes.delete(id);}).catch(()=>{});}
   const result=await pending;
   if(result.full)bytes=result.full.slice(start,start+length);
   else if(result.start===start&&result.length===length)bytes=result.bytes;
  }
  if(!bytes){const result=await request(id,pack,start,length);bytes=result.full?result.full.slice(start,start+length):result.bytes;}
  return bytes;
 }
 return async function fetchPackedSnapshot(name){
  const index=await getIndex();if(!Object.hasOwn(index.files,name))throw Error('Resposta ausente da fotografia publicada.');
  const item=index.files[name],entries=Array.isArray(item?.[0])?item:[item];
  if(entries.length>16||entries.reduce((n,e)=>n+(Array.isArray(e)&&Number.isSafeInteger(e[2])?e[2]:Infinity),0)>25*1024*1024)throw Error('Referência publicada inválida.');
  const parts=[];for(let i=0;i<entries.length;i+=4)parts.push(...await Promise.all(entries.slice(i,i+4).map(e=>segment(e,index))));
  const bytes=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));let offset=0;for(const b of parts){bytes.set(b,offset);offset+=b.length;}
  return new Response(bytes,{status:200,headers:{'Content-Type':'application/octet-stream'}});
 };
}
export const fetchPackedSnapshot=createPackedLoader();
