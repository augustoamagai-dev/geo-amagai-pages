import {cloudAPI} from './cloud-api.js';
export const $=s=>document.querySelector(s);
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=(x,d=0)=>Number(x??0).toLocaleString('pt-BR',{maximumFractionDigits:d});
export const date=x=>x?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não coletado';
export async function api(path,signal){return cloudAPI(path,signal);}
let toastTimer;
export function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;toastTimer=setTimeout(()=>{$('#toast').textContent='';},6000);}
export const fieldLabels={ausente_na_fonte:'Não fornecido pela fonte',nao_consultado:'Não consultado',erro_acesso:'Erro de acesso',resposta_invalida:'Resposta inválida',nao_fornecido_no_esquema:'Campo não oferecido',parcial:'Consulta parcial',confirmado:'Confirmado',confirmado_wfs:'Confirmado na camada WFS'};
export const reasons={matricula_unidade_complementar:"Matrícula complementar da unidade",inscricao_unidade_complementar:"Inscrição complementar da unidade",codigo_unidade_complementar:"Código complementar da unidade",cib_unidade_complementar:"cib complementar da unidade",matricula_complementar:'Matrícula da consulta complementar',inscricao_complementar:'Inscrição da consulta complementar',codigo_complementar:'Código da consulta complementar',cib_complementar:'cib da consulta complementar',id_lote:'ID interno do lote',id_unidade:'ID de unidade',matricula:'Matrícula',matricula_unidade:'Matrícula da unidade',inscricao_unidade:'Inscrição da consulta de unidade',codigo_unidade:'Código cadastral da unidade',inscricao:'Inscrição',codigo:'Código cadastral',endereco:'Endereço',unidade_vinculada:'Unidade vinculada',campos_cadastrais:'Campos cadastrais',nome_territorial:'Nome territorial'};
Object.assign(fieldLabels,{contrato_pendente:'Definição pendente de revisão',contrato_textual_pendente:'Texto pendente de classificação',valor_sem_opcao:'Código sem descrição',excluido_texto_livre:'Texto livre fora do recorte'});
