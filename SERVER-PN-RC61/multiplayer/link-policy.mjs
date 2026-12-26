// Canonical room IDs, never the order chosen by the local UI.
// Once a valid slot has survived a reroll, only a new challenger can displace itself.
export function conflicts(members,used,locked={},owner=null){
 const entries=Object.entries(members),bad={};
 const reject=(id,reason)=>{if(id!==owner)bad[id]??=reason};
 for(const [id,m] of entries)if(used.has(m.species))reject(id,'Specie già registrata');
 for(let i=0;i<entries.length;i++)for(const [id,m] of entries.slice(i+1)){
  const [other,n]=entries[i];
  const type=m.primary??m.types?.[0];
  const reason=m.species===n.species?'Stessa specie':type&&type===(n.primary??n.types?.[0])?'Stesso tipo primario':null;
  if(!reason)continue;
  if(!locked[id]||locked[other]||other===owner)reject(id,reason);
  if(!locked[other]||locked[id]||id===owner)reject(other,reason);
 }
 return bad;
}
// One shared decision for GBA and DS. Only release rejected identities at a
// terminal observation. Keep the reservation and terrain across later samples.
export function resolveSlots(round,members,used,outcomes,release){
 const retry=round.retry??={},locked=round.kept??={};
 for(const id in members)if(retry[id]&&retry[id]!==members[id].id)delete retry[id];
 const bad=conflicts(members,used,locked);
 for(const id in members)if(retry[id])bad[id]??="Reroll";
 for(const id in bad)retry[id]=members[id].id;
 const loss=Object.keys(members).some(id=>!retry[id]&&['ko','fled','lost'].includes(outcomes[id]));
 if(loss||round.lossRequested){
  round.retry={};round.kept={};return true;
 }
 const ended=Object.keys(bad).filter(id=>outcomes[id]);
 if(ended.length){
  for(const id in members)if(!bad[id])locked[id]=true;
  for(const id of ended){delete locked[id];release(id);}
 }
 if(!Object.keys(retry).length)round.kept={};
 return false;
}
