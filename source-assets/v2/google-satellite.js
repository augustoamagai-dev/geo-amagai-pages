// Google Map Tiles API oficial. Credencial/sessão apenas em memória desta aba.
// Nenhum tile é persistido, exportado ou encaminhado pelo servidor local.
const HOST='https://tile.googleapis.com';
export class GoogleSatelliteClient {
  #key=''; #session=null; #fetch; #now;
  constructor({fetchImpl=globalThis.fetch,now=Date.now}={}){this.#fetch=fetchImpl;this.#now=now;}
  get configured(){return Boolean(this.#key);}
  configure(key){
    const value=String(key||'').trim();
    if(!/^[A-Za-z0-9_-]{20,200}$/.test(value))throw Error('Insira uma chave de navegador válida, restrita à Map Tiles API e ao endereço deste site.');
    this.#key=value;this.#session=null;
  }
  forget(){this.#key='';this.#session=null;}
  async #request(url,options={}){
    try{
      const response=await this.#fetch(url,{...options,referrerPolicy:'strict-origin-when-cross-origin',signal:AbortSignal.any([...(options.signal?[options.signal]:[]),AbortSignal.timeout(15000)])});
      if(!response.ok)throw Error('HTTP '+response.status);
      const data=await response.json();
      if(options.signal?.aborted)throw new DOMException('Consulta cancelada','AbortError');
      return data;
    }catch(error){
      if(options.signal?.aborted)throw new DOMException('Consulta cancelada','AbortError');
      // Não propaga corpo de erro/URL: podem conter a credencial enviada.
      const status=/^HTTP \d{3}$/.test(error.message)?' ('+error.message+')':'';
      throw Error('Google Satélite indisponível'+status+'. Confira chave, Map Tiles API, faturamento, restrição de site e cota.');
    }
  }
  async session(signal){
    if(!this.configured)throw Error('Configure a chave do Google Satélite.');
    if(this.#session&&this.#session.expiry*1000>this.#now()+60000)return this.#session;
    const value=await this.#request(HOST+'/v1/createSession?key='+encodeURIComponent(this.#key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mapType:'satellite',language:'pt-BR',region:'BR'}),signal});
    if(typeof value.session!=='string'||!value.session||!Number.isFinite(Number(value.expiry))||Number(value.expiry)*1000<=this.#now()+60000||value.tileWidth!==256||value.tileHeight!==256)throw Error('O Google retornou uma sessão ou grade não reconhecida. A IGC continua disponível.');
    this.#session={session:value.session,expiry:Number(value.expiry)};return this.#session;
  }
  async viewport(view,signal){
    const session=await this.session(signal);
    const values=['north','south','east','west'].map(k=>view[k]);
    if(!values.every(Number.isFinite)||view.north<=view.south||view.north>90||view.south< -90||view.east>180||view.east< -180||view.west>180||view.west< -180||!Number.isInteger(view.zoom)||view.zoom<0||view.zoom>22)throw Error('Enquadramento inválido para o Google Satélite.');
    const query=new URLSearchParams({session:session.session,key:this.#key,...view});
    const data=await this.#request(HOST+'/tile/v1/viewport?'+query,{signal});
    if(typeof data.copyright!=='string'||!data.copyright.trim()||!Array.isArray(data.maxZoomRects))throw Error('Atribuição ou cobertura do Google não disponível. A IGC continua disponível.');
    const rects=data.maxZoomRects.filter(r=>Number.isInteger(r.maxZoom)&&r.maxZoom>=0&&r.maxZoom<=22&&['north','south','east','west'].every(k=>Number.isFinite(r[k])));
    // Exige um retângulo de cobertura para toda a vista; não inventa cobertura.
    const covered=rects.filter(r=>r.north>=view.north&&r.south<=view.south&&r.west<=view.west&&r.east>=view.east);
    if(!covered.length)throw Error('Cobertura do Google não confirmada para toda esta vista. A IGC continua disponível.');
    return {copyright:data.copyright,maxNativeZoom:Math.max(...covered.map(r=>r.maxZoom)),sessionId:session.session};
  }
  tileTemplate(){
    if(!this.#session)throw Error('Sessão Google não iniciada.');
    return HOST+'/v1/2dtiles/{z}/{x}/{y}?'+new URLSearchParams({session:this.#session.session,key:this.#key});
  }
}

export function createGoogleSatellite(L,map,{onFailure,onStatus,client=new GoogleSatelliteClient()}={}){
  let active=false,layer,credit,abort,revision=0;
  const visible=()=>!document.hidden&&map.getContainer().getClientRects().length>0&&getComputedStyle(map.getContainer()).visibility!=='hidden';
  const remove=()=>{if(layer&&map.hasLayer(layer))map.removeLayer(layer);if(credit){credit.remove();credit=null;}};
  const stop=()=>{active=false;++revision;abort?.abort();remove();};
  async function refresh(){
    if(!active)return false;
    const turn=++revision;abort?.abort();abort=new AbortController();remove();
    if(!visible())return false;
    const bounds=map.getBounds();
    try{
      onStatus?.('Carregando Google Satélite…');
      const info=await client.viewport({zoom:map.getZoom(),north:Math.min(89.999,bounds.getNorth()),south:Math.max(-89.999,bounds.getSouth()),east:bounds.getEast(),west:bounds.getWest()},abort.signal);
      if(turn!==revision||!active||!visible())return false;
      credit=L.control({position:'bottomright'});
      credit.onAdd=()=>{const node=L.DomUtil.create('div','google-map-credit');const brand=document.createElement('strong');brand.textContent='Google Maps';const copy=document.createElement('span');copy.textContent=info.copyright;node.append(brand,copy);L.DomEvent.disableClickPropagation(node);return node;};credit.addTo(map);
      const next=L.tileLayer(client.tileTemplate(),{tileSize:256,maxZoom:20,maxNativeZoom:Math.min(20,info.maxNativeZoom),updateWhenIdle:true,keepBuffer:0,referrerPolicy:'strict-origin-when-cross-origin'});
      layer=next;
      next.on('tileerror',()=>{if(!active||layer!==next)return;stop();onFailure?.('Google Satélite com falha nos tiles. A IGC foi mantida como alternativa. Confira a chave e a cota.');});
      layer.addTo(map);onStatus?.('Google Satélite · data de captura não confirmada · lotes e camadas: Prefeitura de Jacareí.');return true;
    }catch(error){
      if(turn!==revision||error.name==='AbortError')return false;
      stop();onFailure?.(error.message);return false;
    }
  }
  map.on('moveend',()=>{void refresh();});
  document.addEventListener('visibilitychange',()=>{void refresh();});
  return {get configured(){return client.configured;},configure(key){stop();layer=null;client.configure(key);},forget(){stop();layer=null;client.forget();},stop,refresh,start(){active=true;return refresh();}};
}
