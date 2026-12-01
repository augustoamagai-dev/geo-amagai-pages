// Feição, não ID cadastral: duas geometrias da mesma unidade permanecem distintas.
export const featureKey=f=>String(f.id??(f.properties?._layer+':'+f.properties?._entity));
export function featureDelta(current,features){const wanted=new Map(features.map(f=>[featureKey(f),f]));return {remove:[...current.keys()].filter(k=>!wanted.has(k)),add:[...wanted].filter(([k])=>!current.has(k))};}
