import {lotModel,unitsModel,field,confirmed,present} from './model.js';
import {esc,fmt,date,fieldLabels} from '../core.js';
const stateText=state=>fieldLabels[state]??state?.replaceAll('_',' ')??'Não consultado';
export function comparisonModel(data){
 const lot=lotModel(data),units=unitsModel(data),p=data.details?.properties??{},address={...lot.street,label:'Endereço',value:lot.title,state:confirmed(lot.street.state)?lot.street.state:p.fieldStates?.endereco??lot.street.state,divergent:lot.number.divergent,alternatives:[lot.street,lot.number]};
 const geometry=field('Área geométrica estimada (m²)',data.zoning?.parcelAreaM2,present(data.zoning?.parcelAreaM2)?'confirmado':data.zoning?.error?'resposta_invalida':'nao_consultado','Análise espacial do lote',data.collectedAt);geometry.format='area';
 const zones=data.zoning?.intersections?.filter(z=>/Zonasconforme/.test(z.layer));
 return {id:lot.id,fields:[address,lot.inscription,lot.code,lot.registration,{...lot.area,label:'Área cadastral (m²)',format:'area'},geometry,
  field('Unidades com vínculo oficial',units.count,units.official?'confirmado':units.state,'União dos vínculos REST/WFS',data.details?.at),
  field('Zonas intersectadas',zones?zones.map(z=>(z.properties?.Sigla??z.layer)+' ('+fmt(z.percent,1)+'%)').join(', ')||'Sem interseção nas zonas analisadas':null,zones?'confirmado':data.zoning?.error?'resposta_invalida':'nao_consultado','Análise espacial · não certifica enquadramento legal',data.collectedAt),
  field('Consulta cadastral',data.details?.at?date(data.details.at):null,data.details?.at?'confirmado':'nao_consultado','Ficha básica do lote',data.details?.at),
  field('Situação da consulta cadastral',stateText(data.details?.status),data.details?.status??'nao_consultado','Ficha básica do lote',data.details?.at)]};
}
export function comparisonCell(f){
 const value=f.divergent?'Valores divergentes · ver fontes':confirmed(f.state)?present(f.value)?f.format==='area'&&typeof f.value==='number'?fmt(f.value,2):String(f.value):'Não fornecido pela fonte':stateText(f.state);
 const alternatives=f.alternatives??[f];
 return esc(value)+'<small class="comparison-source">'+alternatives.map(a=>esc(a.source??'Fonte não informada')+' · '+esc(stateText(a.state))+(a.at?' · '+esc(date(a.at)):'')+(f.divergent&&confirmed(a.state)&&present(a.value)?' · '+esc(a.value):'')).join('<br>')+'</small>';
}
export function comparisonTable(data){
 const rows=data.map(comparisonModel);
 return '<div class="comparison-scroll"><table class="comparison-table"><thead><tr><th>Informação</th>'+rows.map(r=>'<td><strong>Lote '+esc(r.id)+'</strong><br><button class="remove-compare" data-remove="'+esc(r.id)+'">Retirar</button></td>').join('')+'</tr></thead><tbody>'+rows[0].fields.map((f,index)=>'<tr><th>'+esc(f.label)+'</th>'+rows.map(r=>'<td>'+comparisonCell(r.fields[index])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
