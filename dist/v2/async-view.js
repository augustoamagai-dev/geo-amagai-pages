// Uma nova intenção invalida a resposta anterior, mesmo quando o transporte ignora abort.
export function createAsyncView(){
 let generation=0,controller;
 const cancel=()=>{generation++;controller?.abort();};
 return {cancel,async run(work,commit,onError){cancel();const request=generation;controller=new AbortController();const signal=controller.signal;
  try{const value=await work(signal);if(request===generation&&!signal.aborted){commit(value);return true;}}
  catch(error){if(request===generation&&!signal.aborted&&error.name!=='AbortError')onError?.(error);}
  return false;
 }};
}
export async function mapLimited(values,limit,load,signal){
 const input=[...values],results=new Array(input.length);let next=0;
 await Promise.all(Array.from({length:Math.min(input.length,limit)},async()=>{
  while(next<input.length){if(signal?.aborted)throw new DOMException('Consulta cancelada','AbortError');const index=next++;results[index]=await load(input[index],signal);}
 }));
 return results;
}
