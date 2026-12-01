import {esc} from '../core.js';
import {photoSection,wirePhotos} from '../photos.js';

// Bounds: [longitude oeste, latitude sul, longitude leste, latitude norte].
// É contexto do lote, nunca uma testada ou acesso confirmado da unidade.
export function lotViewpoint(bounds){
 if(!Array.isArray(bounds)||bounds.length!==4||bounds.some(v=>typeof v!=='number'||!Number.isFinite(v)))return null;
 const [w,s,e,n]=bounds;
 if(w< -180||e>180||s< -90||n>90||w>=e||s>=n)return null;
 return {lat:(s+n)/2,lng:(w+e)/2};
}
export function streetViewLinks(point){
 if(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180)return {external:null,embed:null,map:null};
 const location=point.lat.toFixed(7)+','+point.lng.toFixed(7);
 const external=new URL('https://www.google.com/maps/@');
 external.search=new URLSearchParams({api:'1',map_action:'pano',viewpoint:location}).toString();
 // Mesmo iframe do mapa dos edifícios: sem Maps Embed API ou chave.
 const embed=new URL('https://www.google.com/maps');
 embed.search=new URLSearchParams({layer:'c',cbll:location,cbp:'12,0,0,0,0',output:'svembed'}).toString();
 const map=new URL('https://www.google.com/maps');
 map.search=new URLSearchParams({q:location,z:'18',output:'embed'}).toString();
 return {external:external.href,embed:embed.href,map:map.href};
}
export function facadeSection(data,unit=null){
 const point=lotViewpoint(data.bounds),links=streetViewLinks(point);
 const context=unit?'Unidade '+unit.id+' · entorno do lote de vínculo':'Lote '+data.feature.properties.id_lote;
 const photos=data.photoReferences?photoSection(data.photoReferences,unit?.id):'<p class="list-state">Referências de imagem não disponíveis nesta resposta.</p>';
 return '<section class="facade-section" aria-label="Fachada e entorno"><span class="eyebrow">IMAGENS E CONTEXTO DA RUA</span><h2>Fachada e entorno</h2><p class="section-meta">'+esc(context)+'</p><h3>Google Maps · Street View</h3><p>Explore a rua e o entorno aproximado do imóvel.</p><p class="hint">Ponto inicial: centro do lote. O panorama pode mostrar outra frente ou rua próxima. A imagem não confirma a fachada exata nem a situação atual'+(unit?'. O panorama não identifica a unidade específica':'')+'. Navegue no visualizador para ajustar a vista.</p><div class="facade-actions"><button type="button" class="street-view-load" '+(!links.embed?'disabled':'')+'>Explorar a rua</button><button type="button" class="street-view-map" '+(!links.map?'disabled':'')+'>Ver mapa</button>'+(links.external?'<a class="street-view-external" href="'+esc(links.external)+'" target="_blank" rel="noopener noreferrer">Abrir no Google ↗</a>':'')+'<button type="button" class="street-view-close" hidden>Fechar visualização</button></div><p class="street-view-status hint" role="status">'+(!point?'Sem coordenada válida do lote para localizar a visualização.':'O Google será carregado somente após clicar em “Explorar a rua” ou “Ver mapa”. Se não houver panorama, use “Ver mapa”.')+'</p><div class="street-view-host"></div><p class="hint">Imagens: Google Maps / Street View · cobertura e data variam conforme o panorama.</p><div class="facade-municipal"><h3>Foto do cadastro municipal</h3><p class="hint">Referências municipais e panorama do Google têm origens e datas independentes.</p>'+photos+'</div></section>';
}

let activeStop=null;
export function stopStreetView(){activeStop?.();}
export function wireFacade(section,data,{autoOpen=false}={}){
 if(!section)return;
 const load=section.querySelector('.street-view-load'),map=section.querySelector('.street-view-map'),close=section.querySelector('.street-view-close'),host=section.querySelector('.street-view-host'),status=section.querySelector('.street-view-status');
 const links=streetViewLinks(lotViewpoint(data.bounds));
 let frame=null,mode=null;
 const stop=()=>{if(frame){frame.remove();frame=null;}mode=null;host.replaceChildren();close.hidden=true;load.hidden=false;map.hidden=false;if(links.embed)status.textContent='Visualizador fechado. Escolha “Explorar a rua” ou “Ver mapa” para abrir novamente.';if(activeStop===stop)activeStop=null;};
 load.disabled=!links.embed;map.disabled=!links.map;
 function open(nextMode){
  const src=nextMode==='map'?links.map:links.embed;
  if(!src||mode===nextMode)return;
  stopStreetView();activeStop=stop;
  mode=nextMode;
  frame=section.ownerDocument.createElement('iframe');
  frame.title=(mode==='map'?'Google Maps':'Google Street View')+' · entorno aproximado do lote';
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.allowFullscreen=true;
  frame.src=src;
  frame.onerror=()=>{status.textContent='Não foi possível abrir o visualizador. Use “Abrir no Google”.';};
  host.replaceChildren(frame);load.hidden=mode==='street';map.hidden=mode==='map';close.hidden=false;
  status.textContent=mode==='map'?'Mapa do Google aberto no ponto aproximado do lote.':'Visualizador da rua aberto. Se não houver panorama, use “Ver mapa” ou “Abrir no Google”.';
 }
 load.onclick=()=>open('street');map.onclick=()=>open('map');
 close.onclick=()=>{stop();load.focus();};
 wirePhotos(section.querySelector('.photo-section'));
 if(autoOpen)open('street');
 return stop;
}
