// Display-only, bounded data. Never changes the validity of the owning team or
// participates in capture, KO, checkpoint or primary-type decisions.
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export const STAT_KEYS=['attack','defense','spAttack','spDefense','speed'];
function label(s){return typeof s==='string'&&s.length<=36&&/^[\p{L}\p{M}\p{N} .’'!?:+\-♀♂×%]+$/u.test(s)&&s.trim()?s.trim():undefined;}
function description(s){return typeof s==='string'&&s.length<=240&&/^[\p{L}\p{M}\p{N} .,’'“”‘"!¡?¿:;&+/()\-♀♂×%…]+$/u.test(s)&&s.trim()?s.trim():undefined;}
export function cleanMonDetails(d,expanded=false){
 if(!d||typeof d!=='object')return null;
 const out={};
 if(integer(d.nature,0,24))out.nature=d.nature;
 if(STAT_KEYS.every(k=>integer(d.stats?.[k],1,1000)))out.stats=Object.fromEntries(STAT_KEYS.map(k=>[k,d.stats[k]]));
 if(integer(d.ability?.id,1,expanded?320:164)){const name=label(d.ability.name),desc=description(d.ability.description);out.ability={id:d.ability.id,...(name?{name}:{}),...(desc?{description:desc}:{})};}
 if(Array.isArray(d.moves)&&d.moves.length===4&&d.moves.every(m=>m===null||integer(m?.id,1,expanded?934:559)&&integer(m.pp,0,255))){
  out.moves=d.moves.map(m=>{if(!m)return null;const name=label(m.name);return {id:m.id,pp:m.pp,...(integer(m.maxPp,1,255)&&m.pp<=m.maxPp?{maxPp:m.maxPp}:{}),...(name?{name}:{})};});
 }
 return Object.keys(out).length?out:null;
}
export function detailField(d,expanded=false){const details=cleanMonDetails(d,expanded);return details?{details}:{};}
