// The capture registry is shared; unknown methods must never be guessed.
export const wildMethods=['grass','water'];
const methodsFor=s=>s.dsTall?['grass','tallGrass','water']:wildMethods;
export const wildEnabled=(r,s)=>s.wildEnabled??!r.wildTracking;
export function availableWildMethods(s,m){
 const row=m?.zone&&s.routes?.['z:'+m.zone.id];
 const method=!s.dsTall&&m?.method==='tallGrass'?'grass':m?.method;
 return methodsFor(s).filter(k=>(!method||method===k)&&!row?.[k]&&!(!s.dsTall&&k==='grass'&&row?.tallGrass));
}
export function exhaustedWild(r,s,m){return m?.kind==='wild'&&r.config.rules.onePerRoute&&m.zone&&!availableWildMethods(s,m).length;}
export function ignoreWild(r,s,id,m,result,identity){
 if(m?.kind!=='wild')return false;
 const closed=s.pairs.some(q=>q.members[id]?.id===m.id)||s.lostAttempts?.some(q=>q.members[id]?.id===m.id);
 if(closed)return r.capacity===3&&!result;
 if(r.capacity===3&&!result&&(s.finished?.[id]&&s.pending[id]?.id===m.id||
     s.waitingPairs?.some(q=>q.members[id]?.id===m.id&&q.finished[id])))return true;
 const ignored=(s.ignoredWild??={})[id]??=[];
 // Archive entries retain their own terminal updates. An unrelated cursor
 // cannot displace a capture, start another row or change the reserved route.
 const queued=(s.waitingPairs||[]).filter(q=>!q.specialKind&&!q.skip&&Object.values(q.members).every(v=>v.kind==='wild'));
 const existing=queued.some(q=>q.members[id]?.id===m.id);
 const own=s.pending?.[id],other=Object.entries(s.pending||{}).find(([k,v])=>k!==id&&v.kind==='wild')?.[1];
 const peers=Object.entries(s.pending||{}).filter(([pid,x])=>pid!==id&&x.kind==='wild').map(([,x])=>x);
 const trioLock=r.capacity===3&&!existing&&(queued.length>0||s.failedValid&&!own||
    own&&own.id!==m.id||peers.some(x=>x.zone&&m.zone&&x.zone.id!==m.zone.id||x.method&&m.method&&x.method!==m.method)||
    Object.hasOwn(s.discarded?.[id]||{},m.id));
 const locked=r.fixedRules&&!existing&&!s.rerollRequired?.[id]&&!s.blocked?.[id]&&(
   queued.length>0||own?.kind==='wild'&&own.id!==m.id||
   other?.zone&&m.zone&&other.zone.id!==m.zone.id||
   other?.method&&m.method&&other.method!==m.method);
 const gate=r.soul.routeCapture;
 const outside=gate&&(!gate.zone||m.zone?.id!==gate.zone.id);
 const suppress=outside||trioLock||locked||ignored.includes(m.id)||(!gate&&!wildEnabled(r,s))||exhaustedWild(r,s,m);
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
 if(!r.fixedRules||q.specialKind||!Object.values(q.members).every(x=>x.kind==='wild')||m.method||!m.zone||!methodsFor(s).includes(method)||!s.routes?.['z:'+m.zone.id]?.[method])return false;
 for(const [id,x] of Object.entries(q.members))markIgnored(s,id,x,q.finished[id]);
 s.waitingPairs=s.waitingPairs.filter(x=>x!==q);s.revision++;return true;
}
