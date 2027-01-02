// RC52: display-only Gen V team projection. This is intentionally separate
// from the existing Emerald events/KO channel; no rule engine consumes it.
import {formFields} from './manual-team.mjs';
import {detailField} from './mon-details.mjs';
import {createHmac} from 'node:crypto';
export const PARTNER_LIVE_TTL=6000;
export const GEN5_GAMES=new Set(['Nero','Bianco','Nero 2','Bianco 2']);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const conditions=new Set(['ok','par','slp','frz','brn','psn']);
export function cleanPartnerTeam(value,expanded=false){
 if(!value||value.version!==1||!digest(value.romSha)||!int(value.frame,0,0xffffffff)||!int(value.sampleAge,0,PARTNER_LIVE_TTL-1)||!Array.isArray(value.party)||value.party.length>6||!value.party.length)return null;
 const party=[];const ids=new Set();
 for(const m of value.party){
  if(!m||!digest(m.id)||ids.has(m.id)||!int(m.species,1,expanded?1025:649)||typeof m.egg!=='boolean'||!int(m.level,m.egg?0:1,100)||!int(m.maxHp,m.egg?0:1,714)||!int(m.hp,0,m.maxHp))return null;
  ids.add(m.id);
  const mon={id:m.id,species:m.species,level:m.level,hp:m.hp,maxHp:m.maxHp,egg:m.egg};
  if(conditions.has(m.condition))mon.condition=m.condition;
  if(typeof m.shiny==='boolean')mon.shiny=m.shiny;
  if(int(m.form,0,31))mon.form=m.form;
  if(typeof m.hpLive==='boolean')mon.hpLive=m.hpLive;
  // No OT, raw PID, nickname, save bytes, RAM or trainer name are sent.
  party.push({...mon,...(expanded?formFields(m):{}),...(!m.egg?detailField(m.details,expanded):{})});
 }
 return {version:1,romSha:value.romSha,frame:value.frame,sampleAge:value.sampleAge,party};
}
export function projectPartnerTeam(memory,token){
 const s=memory?.snapshot;
 if(!memory?.connected||s?.profile!=='nds-gen5-local'||!digest(token)||!digest(memory.romSha)||!Array.isArray(s.party)||s.party.some(m=>typeof m?.id!=='string'||!m.id))return null;
 return cleanPartnerTeam({version:1,romSha:memory.romSha,frame:s.frame,sampleAge:memory.sampleAge,party:s.party.map(m=>({...m,id:createHmac('sha256',token).update('team-v1:'+m.id).digest('hex')}))});
}

