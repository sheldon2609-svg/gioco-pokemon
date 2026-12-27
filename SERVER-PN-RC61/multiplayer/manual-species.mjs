// FIX 12C: only valid linked individuals contribute to the persistent species history.
// This state is part of soul.manualTracker, so it travels with the room checkpoint.
const validSpecies=(n,expanded)=>Number.isInteger(n)&&(expanded?n>=1&&n<=1025:((n>=1&&n<=251)||(n>=277&&n<=411)));
const validIdentity=k=>typeof k==='string'&&/^[a-f0-9]{16}$/.test(k);
const record=(s,n)=>{if(!validSpecies(n,s.expanded))return false;const db=s.obtainedSpecies??={};if(db[n]===true)return false;db[n]=true;return true;};
export function obtainedSet(s){
 // Migration from previous versions: seed from all confirmed pairs, not failed encounters.
 s.obtainedSpecies??={};
 for(const pair of s.pairs)if(pair.result==='caught')for(const m of Object.values(pair.members))record(s,m.species);
 return new Set(Object.keys(s.obtainedSpecies).filter(k=>s.obtainedSpecies[k]===true).map(Number));
}
const key=(id,m)=>validIdentity(m?.identity)?id+':'+m.identity:null;
const shape=m=>({species:m.species,primary:m.primary,secondary:m.secondary??null});
// During the provisional phase, remember observations privately without blacklisting them.
// A discarded pair's drafts are deleted; a confirmed pair inherits the entire observed history.
export function reconcileSpecies(s){
 let changed=false;
 if(!s.obtainedSpecies){s.obtainedSpecies={};changed=true;}
 const drafts=s.speciesDrafts??={},keep=new Set();
 const current=(id,m)=>s.teams?.[id]?.find(x=>x.identity===m.identity);
 for(const pair of s.pairs){if(pair.result!=='caught')continue;
  for(const [id,m] of Object.entries(pair.members)){
   if(record(s,m.species))changed=true;
   const k=key(id,m);if(!k)continue;
   const draft=drafts[k];if(draft){for(const n of draft.species)if(record(s,n))changed=true;}
   const latest=current(id,m)||draft?.latest;
   if(latest){if(record(s,latest.species))changed=true;const next=shape(latest);if(m.species!==next.species||m.primary!==next.primary||(m.secondary??null)!==next.secondary){Object.assign(m,next);changed=true;}}
   if(draft){delete drafts[k];changed=true;}
  }
 }
 for(const members of [s.pending,...(s.waitingPairs||[]).map(q=>q.members),...Object.entries(s.specialPending||{}).flatMap(([id,items])=>items.map(m=>({[id]:m})))])for(const [id,m] of Object.entries(members||{})){
  const k=key(id,m);if(!k)continue;keep.add(k);
  const latest=current(id,m);if(!latest)continue;
  let draft=drafts[k];if(!draft){draft=drafts[k]={species:[],latest:null};changed=true;}
  if(!draft.species.includes(latest.species)){draft.species.push(latest.species);changed=true;}
  const next=shape(latest);if(JSON.stringify(next)!==JSON.stringify(draft.latest)){draft.latest=next;changed=true;}
 }
 for(const k of Object.keys(drafts))if(!keep.has(k)){delete drafts[k];changed=true;}
 return changed;
}
