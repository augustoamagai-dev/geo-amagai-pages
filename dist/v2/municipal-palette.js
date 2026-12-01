// GeoJacareí, estilos públicos verificados em 21/10/2026.
export const municipalSource='https://geosegovplan.jacarei.sp.gov.br/geojacarei/mapas2022/';
export const macroKey='MacrozonasconformePlanoDiretor2025_4',zoneKey='ZonasconformePlanoDiretor2025_5';
export const municipalPalette={
 [macroKey]:{MIA:['#aac97f','Macrozona de Interesse Ambiental'],MDU:['#9a9a9a','Macrozona de Destinação Urbana'],MDI:['#ffc0cb','Macrozona de Destinação Industrial'],MDR:['#ff6201','Macrozona de Destinação Rural']},
 [zoneKey]:{CDE1:['#15949b','Corredor de Desenvolvimento Econômico 1'],'ZAP1-RC':['#59696a','Zona de Adensamento Preferencial 1 - Região Central'],ZEC:['#e31a1c','Zona Especial Central'],ZEV:['#8b9e76','Zona Especial de Várzea'],ZAC:['#b5c4a0','Zonas de Adensamento Controlado'],ZAP1:['#c9c4c0','Zonas de Adensamento Preferencial 1'],ZAP2:['#f8a674','Zonas de Adensamento Preferencial 2'],ZAP2B:['#ff71d0','Zonas de Adensamento Preferencial 2B'],ZAR:['#ffdab9','Zonas de Adensamento Restrito'],'MDR-ZIT':['#c16b00','Zonas de Interesse Turístico em Macrozona de Destinação Rural'],'MIA-ZIT':['#30656e','Zonas de Interesse Turístico em Macrozona de Interesse Ambiental']}
};
export function municipalStyle(key,p={},intensity=1){
 if(!municipalPalette[key])return null;
 const entry=municipalPalette[key][p.Sigla],alpha=key===macroKey ? .5 : .7;
 return {color:p.Sigla==='CDE1'?'#000000':'#232323',opacity:alpha,weight:key===zoneKey&&p.Sigla==='MDR-ZIT'?0:key===macroKey&&p.Sigla==='MDU'?.988:.95,lineCap:'butt',lineJoin:'miter',fillColor:entry?.[0]??'#dedede',fillOpacity:alpha*intensity,dashArray:entry?null:'4 4'};
}
