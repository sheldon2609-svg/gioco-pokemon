// Observations only. No write-back or automatic enforcement.
export function createEventTracker(){
 let prev=null,seen=new Map(),pending=null;
 const inventory=s=>new Map([...s.party.map(m=>[m.id,{...m,location:'party'}]),...(s.boxes||[]).map(m=>[m.id,{...m,location:'box'}])]);
 function reset(){prev=null;seen.clear();pending=null;}
 function update(s){
  const out=[],emit=(type,m,extra={})=>out.push({type,id:m?.id,species:m?.species,metLocation:m?.metLocation,frame:s.frame,...extra});
  if(!prev||s.frame<=prev.frame||s.captures!==null&&prev.captures!==null&&s.captures<prev.captures){reset();if(s.boxes!==null)seen=inventory(s);prev=s;return out;}
  const old=inventory(prev),cur=inventory(s);
  for(const m of s.party){const a=prev.party.find(x=>x.id===m.id);if(a&&!a.egg&&!m.egg&&a.hp>0&&m.hp===0)emit('ko-observed',m);}
  if(s.boxes===null||prev.boxes===null){pending=null;if(s.boxes!==null)for(const [id,m] of cur)seen.set(id,m);prev=s;return out;}
  if(pending&&s.frame>pending.until){if(!pending.reported)emit('capture-unresolved',null);pending=null;}
  const delta=s.captures!==null&&prev.captures!==null?s.captures-prev.captures:0;
  if(delta>0){if(delta===1&&!pending)pending={until:s.frame+3600,reported:false,candidates:new Map()};else{emit('capture-unresolved',null,{count:delta});pending=null;}}
  for(const [id,m] of cur){const a=old.get(id),known=seen.get(id);if(a){if(a.location!==m.location)emit(m.location==='party'?'pc-withdraw':'pc-deposit',m);if(a.egg&&!m.egg)emit('egg-hatched',m);else if(!a.egg&&!m.egg&&a.species!==m.species)emit('species-changed',m,{previous:a.species});}
   else if(!known){emit('acquisition-observed',m,{location:m.location});if(pending&&!m.egg)pending.candidates.set(id,m);}
   seen.set(id,m);
  }
  // Wait until battle ends; avoid interpreting the capture counter alone as an identity.
  if(pending&&!pending.reported&&!s.battle&&pending.candidates.size===1){const m=[...pending.candidates.values()][0];if(cur.has(m.id)){emit('capture-probable',m,{location:cur.get(m.id).location});pending.reported=true;pending=null;}}
  prev=s;return out;
 }
 return {update,reset};
}
