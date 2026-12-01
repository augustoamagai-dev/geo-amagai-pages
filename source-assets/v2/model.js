// Projeção de leitura para a V2. Não altera respostas, registros ou contratos municipais.
export const present=v=>v!==null&&v!==undefined&&v!=='';
export const confirmed=s=>s==='confirmado'||s==='confirmado_wfs';
export function field(label,value,state,source,at){return {label,value,state:state??'nao_consultado',source,at};}
export function recordField(record,key,label,source){return field(label,record?.cadastro?.[key],record?.fieldStates?.[key],source,record?.at);}
export function choose(label,...fields){const available=fields.filter(Boolean),values=available.filter(f=>confirmed(f.state)&&present(f.value)),chosen=values[0]??available[0]??field(label,null,'nao_consultado','Consulta municipal');return {...chosen,label,alternatives:available,divergent:label!=='Identificação complementar'&&new Set(values.map(f=>String(f.value))).size>1};}
export function lotModel(d){
 const p=d.details?.properties??{},at=d.details?.at,states=p.fieldStates??{},base=(key,label)=>field(label,p[key],states[key]??states['cadastro.'+key],'Ficha básica do lote',at),cad=(key,label)=>field(label,p.cadastro?.[key],states['cadastro.'+key],'Cadastro do lote',at),addr=(key,label)=>field(label,p.enderecoCampos?.[key],states['enderecoCampos.'+key],'Endereço do lote',at),add=(key,label)=>recordField(d.lotAdditional,key,label,'Consulta complementar do lote');
 const street=addr('logradouro','Logradouro'),number=choose('Número',addr('numero','Número'),cad('numero','Número'),add('numero','Número'));
 const streetText=confirmed(street.state)&&present(street.value)?street.value:confirmed(states.endereco)&&present(p.endereco)?p.endereco:'Endereço ainda não disponível';
 const title=String(streetText)+(number.divergent?', número divergente entre fontes':confirmed(street.state)&&confirmed(number.state)&&present(number.value)?', '+number.value:'');
 return {id:String(d.feature.properties.id_lote),title,street,number,
  old:choose('Inscrição antiga',cad('nr_inscricao_anterior','Inscrição antiga'),addr('nr_inscricao_anterior','Inscrição antiga'),add('nrInscricaoAnterior','Inscrição antiga')),
  inscription:choose('Inscrição atual',base('inscricao','Inscrição atual'),add('inscricao','Inscrição atual')),
  code:choose('Código cadastral',base('codigo_cadastral','Código cadastral'),add('nrCadastroImobiliario','Código cadastral')),
  registration:choose('Matrícula informada do lote',base('matricula','Matrícula'),add('nrMatricula','Matrícula')),
  bairro:addr('bairro','Bairro informado no endereço'),development:choose('Loteamento cadastral',cad('loteamento','Loteamento'),addr('nm_loteamento','Loteamento')),
  cep:addr('cep','CEP'),complement:choose('Complemento do lote',addr('complemento_endereco','Complemento'),cad('complemento_endereco','Complemento')),
  block:cad('nr_quadra_loteamento','Quadra do loteamento'),parcel:cad('nr_lote_loteamento','Lote no loteamento'),area:base('area_lote','Área cadastral do lote'),
  construction:d.cadastralItems?.items?.find(i=>i.id===2),use:d.cadastralItems?.items?.find(i=>i.id===55),declaredUnits:d.cadastralItems?.items?.find(i=>i.id===4)};
}
export function unitsModel(d){
 const p=d.details?.properties??{},rest=Array.isArray(p.unidades)&&p.fieldStates?.unidades==='confirmado',links=d.unitIdentification?.links??[],known=new Map();
 const put=(id,props={},source)=>{id=String(id);if(!known.has(id))known.set(id,{id,features:[],list:null,wfs:null,sources:[]});const u=known.get(id);if(source==='rest')u.list=props;if(source==='wfs')u.wfs=props;if(!u.sources.includes(source))u.sources.push(source);return u;};
 if(rest)for(const u of p.unidades)put(u.id,u,'rest');
 for(const w of links)put(w.id,w,'wfs');
 const official=rest||links.length>0;
 for(const g of d.units??[]){if(!official||known.has(String(g.id))){const u=put(g.id,{},official?'geometry':'spatial');u.features.push(g);if(!u.list&&!u.wfs)u.list=g.properties?.cadastro??g.properties;}}
 const rows=[...known.values()].map(u=>{
  const detail=d.unitDetails?.find(r=>String(r.entity)===u.id),additional=d.unitAdditional?.find(r=>String(r.entity)===u.id),items=d.unitCadastralItems?.find(r=>String(r.entity)===u.id),correlation=d.unitCorrelations?.find(r=>String(r.entity)===u.id),own=(key,label)=>recordField(detail,key,label,'Cadastro próprio da unidade'),extra=(key,label)=>recordField(additional,key,label,'Complemento da unidade'),c=u.list??u.features[0]?.properties?.cadastro??u.wfs?.fields??{};
  const wfs=field('Inscrição composta WFS',u.wfs?.inscricao,u.wfs?.inscricao!=null?'confirmado_wfs':'nao_consultado','Vínculo WFS de unidade',d.unitIdentification?.collectedAt);
  const listInscription=field('Inscrição publicada na lista do lote',c.inscricao,c.inscricao!=null?'confirmado':'nao_consultado','Lista do lote · pode repetir o prefixo do lote',d.details?.at);
  let inscription=choose('Inscrição da unidade',own('inscricao','Inscrição'),extra('inscricao','Inscrição'),wfs);
  if(!inscription.alternatives.some(f=>confirmed(f.state)&&present(f.value)))inscription=choose('Inscrição publicada na lista do lote',listInscription);
  const operation=choose('Identificação complementar',extra('aptoSalaGaragem','Apartamento / sala / garagem'),extra('sala','Sala'),extra('loja','Loja'),recordField(correlation,'complementoCorrelacao','Complemento','Correlação municipal da unidade'),recordField(correlation,'complemento','Complemento','Correlação municipal da unidade'),own('complemento_endereco','Complemento'));
  return {...u,official,detail,additional,items,correlation,inscription,listInscription,operation,
   old:choose('Inscrição antiga da unidade',own('nr_inscricao_anterior','Inscrição antiga'),extra('nrInscricaoAnterior','Inscrição antiga')),
   code:choose('Código cadastral da unidade',own('nr_cadastro_imobiliario','Código'),extra('nrCadastroImobiliario','Código'),field('Código da lista',c.nr_cadastro_imobiliario,c.nr_cadastro_imobiliario!=null?'confirmado':'nao_consultado','Lista do lote',d.details?.at)),
   registration:choose('Matrícula própria da unidade',own('nr_matricula','Matrícula'),extra('nrMatricula','Matrícula')),
   number:choose('Número da unidade',own('numero','Número'),extra('numero','Número')),floor:extra('andar','Andar informado'),
   group:present(c.edificacao)?String(c.edificacao):null,sequence:present(c.unidade)?String(c.unidade):null,type:present(c.tipo)?String(c.tipo):null,
   area:items?.items?.find(i=>i.id===7),use:items?.items?.find(i=>i.id===68),geometries:u.features.filter(f=>f.geometry),
   label:confirmed(operation.state)&&present(operation.value)?String(operation.value):'Unidade '+(present(c.unidade)?c.unidade:u.id)};
 });
 return {rows,official,count:official?rows.length:null,restCount:rest?new Set(p.unidades.map(u=>String(u.id))).size:null,
  state:rest?(p.unidades.length?'lista_fornecida':'lista_vazia'):links.length?'vinculo_wfs':p.fieldStates?.unidades??d.unitLinkStatus??'nao_consultado',
  geometryCount:rows.flatMap(u=>u.geometries).length};
}
export function filterUnits(rows,{query='',group='',type='',sort='sequence'}={}){const q=query.trim().toLocaleLowerCase('pt-BR');return rows.filter(u=>(!group||u.group===group)&&(!type||u.type===type)&&(!q||[u.id,u.label,u.type,u.group,...[u.inscription,u.old,u.code,u.registration].flatMap(f=>(f?.alternatives??[f]).map(a=>a?.value))].some(v=>present(v)&&String(v).toLocaleLowerCase('pt-BR').includes(q)))).slice().sort((a,b)=>{const get=u=>sort==='id'?u.id:sort==='inscription'?u.inscription.value:sort==='area'?(confirmed(u.area?.state)&&typeof u.area?.value==='number'?u.area.value:null):[u.group??'',u.sequence??'',u.id].join('.');const av=get(a),bv=get(b);if(!present(av))return present(bv)?1:0;if(!present(bv))return -1;if(sort==='area'&&av!==bv)return av-bv;return String(av).localeCompare(String(bv),'pt-BR',{numeric:true})||a.id.localeCompare(b.id,'pt-BR',{numeric:true});});}
