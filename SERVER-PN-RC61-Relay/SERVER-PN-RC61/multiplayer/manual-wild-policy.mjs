// The capture registry is shared; unknown methods must never be guessed.
export const wildMethods=['grass','tallGrass','water'];
export const wildEnabled=(r,s)=>s.wildEnabled??!r.wildTracking;
export function availableWildMethods(s,m){
 const row=m?.zone&&s.routes?.['z:'+m.zone.id];
 return wildMethods.filter(k=>(!m?.method||m.method===k)&&!row?.[k]);
}
export function exhaustedWild(r,s,m){return m?.kind==='wild'&&r.config.rules.onePerRoute&&m.zone&&!availableWildMethods(s,m).length;}
export function ignoreWild(r,s,id,m,result,identity){
 if(m?.kind!=='wild'||s.pairs.some(q=>q.members[id]?.id===m.id)||s.lostAttempts?.some(q=>q.members[id]?.id===m.id))return false;
 const ignored=(s.ignoredWild??={})[id]??=[];
 const suppress=ignored.includes(m.id)||!wildEnabled(r,s)||exhaustedWild(r,s,m);
 if(!suppress)return false;
 if(!ignored.includes(m.id)){ignored.push(m.id);if(ignored.length>32)ignored.shift();s.revision++;}
 if(result==='caught'&&/^[a-f0-9]{16}$/.test(identity||''))((s.discarded??={})[id]??={})[m.id]=identity;
 return true;
}
export function discardExhaustedQueue(r,s){
 if(!r.fixedRules)return;
 const live=Object.entries(s.pending||{});
 if(live.length&&live.every(([,m])=>m.kind==='wild')&&live.some(([,m])=>exhaustedWild(r,s,m))){
  for(const [id,m] of live){markIgnored(s,id,m,s.finished?.[id]);if(s.active?.[id]?.id===m.id)delete s.active[id];}
  s.pending={};s.finished={};s.outcomes={};s.blocked={};s.rerollRequired={};s.rerollEligible={};s.failedValid=false;s.lossRequested=false;s.skipRequested=false;s.revision++;
 }
 s.waitingPairs=(s.waitingPairs||[]).filter(q=>{
  if(q.specialKind||!Object.values(q.members).every(m=>m.kind==='wild')||!Object.values(q.members).some(m=>exhaustedWild(r,s,m)))return true;
  for(const [id,m] of Object.entries(q.members))markIgnored(s,id,m,q.finished[id]);
  s.revision++;return false;
 });
}

function markIgnored(s,id,m,result){
 const ignored=(s.ignoredWild??={})[id]??=[];if(!ignored.includes(m.id)){ignored.push(m.id);if(ignored.length>32)ignored.shift();}
 if(result==='caught'&&/^[a-f0-9]{16}$/.test(m.identity||''))((s.discarded??={})[id]??={})[m.id]=m.identity;
}
export function ignoreUnknownUsed(r,s,q,method){
 const m=q.members[r.host]||Object.values(q.members)[0];
 if(!r.fixedRules||q.specialKind||!Object.values(q.members).every(x=>x.kind==='wild')||m.method||!m.zone||!wildMethods.includes(method)||!s.routes?.['z:'+m.zone.id]?.[method])return false;
 for(const [id,x] of Object.entries(q.members))markIgnored(s,id,x,q.finished[id]);
 s.waitingPairs=s.waitingPairs.filter(x=>x!==q);s.revision++;return true;
}
