const types=new Set(['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark']);
const methods=new Set(['grass','tallGrass','water']);
const fail=s=>{throw Object.assign(Error(s),{status:409});};
const owns=(o,k)=>Object.hasOwn(o,k);
export function cleanEncounter(x){if(!x||!/^([a-f0-9]{32})$/.test(x.id)||!Number.isInteger(x.species)||!((x.species>=1&&x.species<=251)||(x.species>=277&&x.species<=411))||!Number.isInteger(x.level)||x.level<1||x.level>100||!types.has(x.primary))return null;return {id:x.id,species:x.species,level:x.level,primary:x.primary};}
function state(r){return r.soul.manualTracker??={pending:{},seen:{},pairs:[],routes:{},blocked:{},revision:0};}
export function manualView(r){const s=state(r),rules=r.config.rules,players=r.players,mons=players.map(p=>s.pending[p.id]).filter(Boolean),used=new Set(s.pairs.flatMap(pair=>Object.values(pair.members).map(m=>m.species)));const reasons=[];
 if(rules.duplicates&&mons.some(m=>used.has(m.species)))reasons.push('Specie già registrata');
 if(rules.sharedReroll&&new Set(mons.map(m=>m.species)).size!==mons.length)reasons.push('Stessa specie nella coppia');
 if(rules.typeClause&&new Set(mons.map(m=>m.primary)).size!==mons.length)reasons.push('Stesso tipo primario');
 const full=players.length===r.capacity&&mons.length===r.capacity,blocked=Object.keys(s.blocked).length>0;
 return {version:1,pending:s.pending,pairs:s.pairs,routes:s.routes,activeRoute:s.activeRoute??null,revision:s.revision,blocked:s.blocked,status:reasons.length||blocked?'invalid':full?'valid':'waiting',reasons:reasons.length?reasons:blocked?['Attesa dei nuovi incontri']:[],};}
export function observeManual(r,p,value){const m=cleanEncounter(value);if(!m)return false;const s=state(r);if(s.seen[p.id]===m.id)return false;s.seen[p.id]=m.id;s.pending[p.id]=m;delete s.blocked[p.id];s.revision++;
 const v=manualView(r);if(r.config.rules.sharedReroll&&r.players.length===r.capacity&&r.players.every(x=>s.pending[x.id])&&v.reasons.some(x=>x!=='Attesa dei nuovi incontri')&&!Object.keys(s.blocked).length){for(const x of r.players)s.blocked[x.id]=true;}
 return true;}
export function manualCommand(r,p,d,now){if(p.id!==r.host)fail('Solo l’host può confermare');if(!r.started||!r.manualTracker)fail('Tracker non disponibile');const s=state(r);
 if(d.action==='confirm'){const v=manualView(r);if(v.status!=='valid'||d.revision!==s.revision||!['caught','lost'].includes(d.result)||!r.players.every(x=>x.last!==null&&now-x.last<8000))fail('La coppia non è più confermabile');if(s.pairs.length>=2000)fail('Registro pieno');s.pairs.push({id:s.revision,result:d.result,at:now,members:structuredClone(s.pending)});s.pending={};s.blocked={};s.revision++;return;}
 if(d.action==='method'){if(!r.config.rules.onePerRoute||!methods.has(d.method)||typeof d.used!=='boolean'||typeof d.route!=='string')fail('Metodo non valido');const name=d.route.trim().replace(/\s+/g,' ');if(!name||name.length>60||!/^[\p{L}\p{N} ._'-]+$/u.test(name))fail('Nome percorso non valido');const k='r:'+name.toLowerCase();if(!owns(s.routes,k)&&Object.keys(s.routes).length>=500)fail('Registro percorsi pieno');const row=s.routes[k]??={name,grass:false,tallGrass:false,water:false};row[d.method]=d.used;s.activeRoute=row.name;return;}
 fail('Comando tracker sconosciuto');}
