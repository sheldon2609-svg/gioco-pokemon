// Separate queue for special acquisitions. Only complete, validated pairs can enter the normal history.
import {pairReasons,rememberDiscard,discardedIdentity} from './manual-confirmations.mjs';
const kinds=new Set(['gift','egg','static']);
const identity=k=>typeof k==='string'&&/^[a-f0-9]{16}$/.test(k);
const failed=v=>['ko','fled','lost'].includes(v);
export function observeSpecial(r,s,p,value,clean,now){
 if(!Array.isArray(value?.specialEvents)||value.specialEvents.length>256)return false;
 let changed=false;const id=p.id;if(Number.isInteger(value.eggs)&&value.eggs>=0&&value.eggs<=426){s.eggs??={};if(s.eggs[id]!==value.eggs){s.eggs[id]=value.eggs;changed=true;}}const all=s.specialPending??={},mine=all[id]??=[],seen=(s.specialSeen??={})[id]??={};
 const linked=k=>identity(k)&&[...s.pairs,...(s.waitingPairs||[]),{members:s.pending}].some(q=>q.members[id]?.identity===k);
 for(const raw of value.specialEvents){
  if(!raw||!kinds.has(raw.kind)||!['active','caught','ko','fled','lost','cleared'].includes(raw.result))continue;
  const m=clean(raw);if(!m||m.kind!==raw.kind)continue;
  if(raw.kind!=='static'&&raw.result!=='caught')continue;
  if(raw.result==='caught'&&!identity(raw.identity)&&raw.kind!=='static')continue;
  if(raw.identity&&(linked(raw.identity)||discardedIdentity(s,id,raw.identity)||mine.some(e=>e.id!==m.id&&e.identity===raw.identity)))continue;
  const old=mine.find(e=>e.id===m.id);
  if(seen[m.id]&&!old)continue;
  if(!old&&Object.keys(seen).length>=4096)continue;
  if(!old&&mine.length>=128)continue;
  if(old&&old.result!=='active'&&!(old.result==='caught'&&!old.identity&&raw.result==='caught'&&identity(raw.identity)))continue;
  if(raw.result==='cleared'){if(old){mine.splice(mine.indexOf(old),1);changed=true;}seen[m.id]=true;continue;}
  const next={...m,result:raw.result,...(identity(raw.identity)?{identity:raw.identity}:{} )};
  if(old&&JSON.stringify(old)===JSON.stringify(next))continue;
  if(old)Object.assign(old,next);else mine.push(next);
  seen[m.id]=true;changed=true;
 }
 const queue=s.waitingPairs??=[];
 if(r.players.length===r.capacity){
  for(const kind of kinds){
   while(queue.length<2000){
    const entries=r.players.map(x=>(all[x.id]||[]).find(e=>e.kind===kind));
    if(entries.some(e=>!e||e.result==='active'||e.result==='caught'&&!identity(e.identity)))break;
    const members=Object.fromEntries(r.players.map((x,i)=>[x.id,entries[i]]));
    const finished=Object.fromEntries(r.players.map((x,i)=>[x.id,entries[i].result]));
    const reasons=pairReasons(r,s,members),captureFailed=kind==='static'&&(reasons.length>0||entries.some(e=>failed(e.result)));
    const q={id:++s.revision,members,finished,at:now,specialKind:kind,skip:false,captureFailed};
    for(const x of r.players){const list=all[x.id];list.splice(list.indexOf(members[x.id]),1);}
    if(q.captureFailed)rememberDiscard(s,q);
    queue.push(q);changed=true;
   }
  }
 }
 if(changed)s.revision++;
 return changed;
}
export function specialView(s){return Object.fromEntries(Object.entries(s.specialPending||{}).map(([id,items])=>[id,items.map(m=>({...m}))]));}
export function specialCompatibility(r,s){const out={};for(const kind of kinds){const items=r.players.map(p=>(s.specialPending?.[p.id]||[]).find(e=>e.kind===kind)).filter(Boolean);if(items.length){const members=Object.fromEntries(r.players.flatMap(p=>{const m=(s.specialPending?.[p.id]||[]).find(e=>e.kind===kind);return m?[[p.id,m]]:[];}));const reasons=pairReasons(r,s,members);out[kind]={status:reasons.length?'invalid':items.length===r.capacity?'valid':'waiting',reasons};}}return out;}
