import {detailField} from './mon-details.mjs';
import {levelCapView} from './manual-level-cap.mjs';
import {provisionalPairs,pairReasons,discardedIdentity} from './manual-confirmations.mjs';
const types=new Set(['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark']);
export const identity=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x)?x:null;
// Display only. The identity, species and rules never depend on the picture.
export function formFields(m){
 return {...(Number.isInteger(m.spriteId)&&m.spriteId>=10001&&m.spriteId<12000?{spriteId:m.spriteId}:{}),
  ...(['Mega','Ultra','Mossa Z','Dynamax','Gigamax','Teracristal','Archeorisveglio'].includes(m.gimmick)?{gimmick:m.gimmick}:{}),
  ...(m.shiny===true?{shiny:true}:{})};
}
export function cleanTeam(value,expanded=false){if(!Array.isArray(value)||value.length>6)return null;const result=[];for(const m of value){if(!m||!identity(m.identity)||!Number.isInteger(m.species)||!(expanded?m.species>=1&&m.species<=1025:((m.species>=1&&m.species<=251)||(m.species>=277&&m.species<=411)))||!(types.has(m.primary)||expanded&&m.primary==='fairy'))return null;result.push({...(expanded?formFields(m):{}),identity:m.identity,species:m.species,primary:m.primary,secondary:(types.has(m.secondary)||expanded&&m.secondary==='fairy')&&m.secondary!==m.primary?m.secondary:null,...(Number.isInteger(m.hp)&&m.hp>=0&&m.hp<=65535?{hp:m.hp}:{}),...(Number.isInteger(m.maxHp)&&m.maxHp>0&&m.maxHp<=65535&&Number.isInteger(m.hp)&&m.hp>=0&&m.hp<=m.maxHp?{maxHp:m.maxHp}:{}),...(Number.isInteger(m.level)&&m.level>=1&&m.level<=100?{level:m.level}:{}),...detailField(m.details,expanded)});}return new Set(result.map(m=>m.identity)).size===result.length?result:null;}
// Never guess links from species. An identity is attached only to a completed encounter.
export function bindIdentity(s,id,end){const key=identity(end?.identity);if(!key||!['caught','selected'].includes(end?.result))return false;let changed=false;const captured=s.pairs.filter(p=>['caught','lost','skipped'].includes(p.result));const targets=[s.pending[id],...captured.map(p=>p.members[id])].filter(m=>m?.id===end.id);if(!targets.length)return false;if(captured.some(p=>p.members[id]?.identity===key&&p.members[id]?.id!==end.id))return false;for(const m of targets){if(m.species!==end.species||m.kind!==end.kind||m.identity)continue;m.identity=key;changed=true;}return changed;}
export function observeTeam(r,s,p,value){if(!Object.hasOwn(value||{},'team'))return false;const team=cleanTeam(value.team,r.config.expandedProfile==='expanded-118-room-v1'),id=p.id;s.teams??={};let changed=false;if(r.fixedRules&&r.config.rules.sharedFaint&&team){for(const m of team){if(m.hp!==0||!Number.isInteger(m.maxHp)||m.maxHp<1)continue;const ledger=(s.faintedIdentities??={})[id]??={};if(!Object.hasOwn(ledger,m.identity)&&Object.keys(ledger).length<2048){ledger[m.identity]=true;changed=true;}}}if(JSON.stringify(s.teams[id]??null)===JSON.stringify(team))return changed;s.teams[id]=team;return true;}
function visible(r,s,now){return Object.fromEntries(r.players.map(p=>[p.id,now!==undefined&&(p.last===null||now-p.last>=8000||p.manualConnected!==true)?null:s.teams?.[p.id]??null]));}
export function updateTeamOrder(r,s){const teams=visible(r,s),complete=r.players.every(p=>teams[p.id]!==null),order=s.teamOrder??=[];let changed=false;const pairs=[...s.pairs.filter(p=>p.result==='caught'),...provisionalPairs(s)],ids=new Set(pairs.map(p=>p.id));for(let i=order.length-1;i>=0;i--)if(!ids.has(order[i])){order.splice(i,1);changed=true;}for(const pair of pairs){const inTeam=r.players.some(p=>teams[p.id]?.some(m=>m.identity===pair.members[p.id]?.identity));if(inTeam&&!order.includes(pair.id)){order.push(pair.id);changed=true;}else if(!inTeam&&complete&&order.includes(pair.id)){order.splice(order.indexOf(pair.id),1);changed=true;}}return changed;}
export function recordSharedFaint(r,s,now){
 if(!r.fixedRules||!r.config.rules.sharedFaint)return false;
 let changed=false;
 for(const pair of s.pairs){if(pair.result!=='caught')continue;
  for(const p of r.players){const expected=pair.members[p.id];if(!expected?.identity)continue;
   const live=p.manualConnected===true&&p.last!==null&&(now===undefined||now-p.last<8000);
   const actual=live?s.teams?.[p.id]?.find(m=>m.identity===expected.identity):null;
   if((s.faintedIdentities?.[p.id]?.[expected.identity]===true||actual?.hp===0)&&!pair.fainted?.[p.id]){(pair.fainted??={})[p.id]=true;changed=true;}
  }
 }
 if(changed)s.revision++;
 return changed;
}
export function teamView(r,s,now){const cap=levelCapView(r);const teams=visible(r,s,now),players=r.players,known=players.every(p=>teams[p.id]!==null),rows=[],linked=new Set(),dupes={};for(const p of players){const counts={};for(const m of teams[p.id]||[])counts[m.primary]=(counts[m.primary]||0)+1;dupes[p.id]=counts;}
 const pairs=[...s.pairs.filter(p=>p.result==='caught'),...provisionalPairs(s),...(r.players.every(p=>s.pending[p.id])&&Object.values(s.pending).some(m=>m.identity)?[{id:'live',result:'pending',members:s.pending}]:[])];const index=new Map(pairs.map(p=>[p.id,p])),old=new Set(s.teamOrder||[]);const ordered=[...old,...pairs.map(p=>p.id).filter(id=>!old.has(id))];for(const id of ordered){const pair=index.get(id);if(!pair)continue;const members={},reasons=[];for(const p of players){const expected=pair.members[p.id];const current=teams[p.id]?.find(m=>m.identity===expected?.identity);if(current)linked.add(p.id+':'+current.identity);members[p.id]={mon:current||null,expected:expected||null,state:current?'present':teams[p.id]===null?'waiting':!expected?.identity?'unbound':'absent'};}
 if(!Object.values(members).some(m=>m.mon))continue;for(const p of players){const m=members[p.id];if(m.state==='absent')reasons.push({code:'missing',player:p.id});if(m.state==='unbound'&&pair.result!=='pending')reasons.push({code:'unbound',player:p.id});if(cap.enabled&&Number.isInteger(m.mon?.level)&&m.mon.level>cap.limit)reasons.push({code:'levelCap',player:p.id,limit:cap.limit,level:m.mon.level});if(r.config.rules.typeClause&&m.mon&&dupes[p.id][m.mon.primary]>1)reasons.push({code:'duplicate',player:p.id,type:m.mon.primary});}
 if(r.config.rules.sharedFaint&&(Object.keys(pair.fainted||{}).length||players.some(p=>s.faintedIdentities?.[p.id]?.[pair.members[p.id]?.identity]===true)))reasons.push({code:'sharedFaint'});
 if(pair.result==='pending')for(const message of pairReasons(r,s,pair.members))reasons.push({code:'pendingRule',message});
 const present=Object.values(members).map(m=>m.mon).filter(Boolean),current=Object.values(members).map(m=>m.mon||m.expected).filter(Boolean);if(r.config.rules.typeClause&&new Set(current.map(m=>m.primary)).size!==current.length)reasons.push({code:'pairType'});if(r.fixedRules&&pair.result==='caught'&&new Set(current.map(m=>m.species)).size!==current.length)reasons.push({code:'pairSpecies'});rows.push({id:'pair:'+id,...(pair.shinyOwner?{shinyOwner:pair.shinyOwner}:{}),members,reasons,status:reasons.length?'invalid':pair.result==='pending'?'pending':present.length===players.length?'valid':'waiting'});}
 for(const p of players)for(const m of teams[p.id]||[]){if(linked.has(p.id+':'+m.identity))continue;const members=Object.fromEntries(players.map(x=>[x.id,{mon:x.id===p.id?m:null,expected:null,state:x.id===p.id?'present':'unbound'}]));const dead=r.config.rules.sharedFaint&&s.faintedIdentities?.[p.id]?.[m.identity]===true,failed=discardedIdentity(s,p.id,m.identity),special=r.soul.shinyBonus?.current?.members[p.id]?.identity===m.identity||(s.specialPending?.[p.id]||[]).some(e=>e.identity===m.identity);const reasons=[{code:dead?'sharedFaint':failed?'lostPair':special?'specialPending':'unlinked',player:p.id}];if(cap.enabled&&Number.isInteger(m.level)&&m.level>cap.limit)reasons.push({code:'levelCap',player:p.id,limit:cap.limit,level:m.level});if(r.config.rules.typeClause&&dupes[p.id][m.primary]>1)reasons.push({code:'duplicate',player:p.id,type:m.primary});rows.push({id:(failed?'lost:':special?'special:':'mon:')+p.id+':'+m.identity,members,reasons,status:!dead&&!failed&&special&&reasons.length===1?'pending':'invalid'});}
 // Evaluate only the displayed party. Never change encounter eligibility or the ledger.
 if(known&&r.fixedRules&&r.allowSharedPrimary===false&&players.length===2){
  const occupied=new Map();
  // Rows follow teamOrder, independently of party-slot order or who is viewing.
  for(const row of rows){
   if(row.status!=='valid')continue;
   const live=players.map(p=>[p.id,row.members[p.id].mon]);
   if(live.some(([,m])=>!m?.primary||m.egg||m.hp===0))continue;
   for(const [player,m] of live){
    const owner=occupied.get(m.primary);
    if(owner&&owner!==player)row.reasons.push({code:'sharedPrimary',player,type:m.primary});
   }
   if(row.reasons.length)row.status='invalid';
   else for(const [player,m] of live)occupied.set(m.primary,player);
  }
 }
 return {known,counts:Object.fromEntries(players.map(p=>[p.id,teams[p.id]?.length??null])),rows};}
