// O JSON extenso só é serializado após a abertura explícita da evidência.
export function wireEvidence(details,readData){
 if(!details)return;
 let loaded=false;
 details.ontoggle=()=>{if(details.open&&!loaded){details.querySelector('pre').textContent=JSON.stringify(readData(),null,2);loaded=true;}};
}
