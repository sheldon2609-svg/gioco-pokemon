// The ledger (including this lock) is part of the coordinated checkpoint.
// A null zone means no normal encounter is armed. Specials have independent rules.
const regular=m=>m?.kind==='wild';
function reserved(s){
 const t=s.manualTracker;
 return Object.values(t?.pending||{}).find(regular)?.zone||
  t?.waitingPairs?.filter(q=>!q.specialKind).flatMap(q=>Object.values(q.members)).find(regular)?.zone||
  (s.ssRound&&s.ssRound.method!=='static'?s.ssRound.location:null);
}
export function enterRouteMode(r){
 const s=r.soul;if(s.routeCapture)return false;
 const t=s.manualTracker;
 for(const m of [...Object.values(t?.pending||{}),...(t?.waitingPairs||[]).flatMap(q=>Object.values(q.members))])if(regular(m))delete m.method;
 s.routeCapture={zone:reserved(s)??null,serial:0};
 return true;
}
export function closeRoute(s){
 if(s.routeCapture?.zone){s.routeCapture.zone=null;s.routeCapture.serial++;}
}
export function moved(r,p,z){
 const s=r.soul,zone=s.routeCapture?.zone;
 if(!zone||!z||p.id!==r.host||zone.id===z.id||reserved(s))return false;
 closeRoute(s);return true;
}
export function armRoute(r,p,d,t,now,current){
 const gate=r.soul.routeCapture;
 const fail=message=>{throw Object.assign(Error(message),{status:409})};
 if(p.id!==r.host)fail('Solo l’host può attivare la cattura');
 if(!r.started||!r.fixedRules||!gate||!t||r.defeat||r.suspended||r.recoveryRequired||r.checkpoints?.pending||
    r.players.length!==r.capacity||r.players.some(x=>x.last==null||now-x.last>=8000||!x.routeClient))
  fail('Attendi tutti i giocatori online con la versione 23.3 e la fine del checkpoint');
 if(gate.zone||reserved(r.soul)||gate.serial!==d.serial||d.runId!==r.runId||
    (d.epoch??null)!==(r.checkpoints?.restore?.id??null))fail('Tentativo già attivo o richiesta scaduta');
 if(!current||current.id!==d.zoneId||t.zones?.[p.id]?.id!==current.id)fail('Attendi la posizione aggiornata dell’host');
 const row=t.routes?.['z:'+current.id],tall=['Nero','Nero 2'].includes(r.config.game);
 if(row?.grass&&row.water&&(!tall||row.tallGrass))fail('Catture esaurite in questa zona');
 gate.zone={id:current.id,name:current.name};gate.serial++;
}
