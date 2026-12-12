// RC61: authenticated, encrypted snapshot of a completed group checkpoint.
// A dedicated server-only key is required; NEVER use the shared relay access key.
import {createCipheriv,createDecipheriv,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
export const MAX_CAPSULE=700000;
const hex=(x,n)=>typeof x==='string'&&new RegExp(`^[a-f0-9]{${n}}$`).test(x);
const codeOk=x=>typeof x==='string'&&/^[A-F0-9]{12}$/.test(x);
const error=(message,status=409)=>{throw Object.assign(Error(message),{status});};
const aad=Buffer.from('pokenexus-room-recovery-v1');
export function recoveryCodec(secret,accessKey){
 if(secret==null||secret==='')return null;
 if(!hex(secret,64)||secret.toLowerCase()===accessKey?.toLowerCase())throw Error('POKENEXUS_RECOVERY_KEY deve essere una chiave server separata di 64 caratteri esadecimali');
 const key=Buffer.from(secret,'hex');
 function seal(r,item){
  if(!r.started||!item||r.players.length!==r.capacity||!r.players.every(p=>p.ready&&hex(item.acks[p.id],64)))return null;
  // Preserve the original room code, identities, ROM fingerprints, seeds and registry at the completed checkpoint only.
  const room={...r,players:r.players.map(p=>({...p,last:null,snapshot:null,capStatus:null,checkpointReady:false,restoreReady:null})),soul:item.soul,events:item.events,seen:item.seen,checkpoints:{history:[item],pending:null,last:item.time}};
  const plain=Buffer.from(JSON.stringify({version:1,room}));if(plain.length>4000000)return null;
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
  const encrypted=Buffer.concat([cipher.update(deflateRawSync(plain)),cipher.final()]);
  const capsule=Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
  return capsule.length<=MAX_CAPSULE?capsule:null;
 }
 function open(capsule,code,token,now){
  if(!codeOk(code)||!hex(token,64)||typeof capsule!=='string'||capsule.length>MAX_CAPSULE||!/^[A-Za-z0-9_-]+$/.test(capsule))error('Archivio recupero non valido',400);
  let r;try{const b=Buffer.from(capsule,'base64url');if(b.length<29)throw Error();const cipher=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));cipher.setAAD(aad);cipher.setAuthTag(b.subarray(12,28));const plain=inflateRawSync(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]),{maxOutputLength:4000000});const x=JSON.parse(plain);if(x.version!==1)throw Error();r=x.room;}catch{error('Archivio recupero non autentico o chiave server cambiata',403);}
  const host=r?.players?.find(p=>p.id===r.host),item=r?.checkpoints?.history?.[0];
  if(r?.code!==code||!r.started||!host||!hex(host.auth,64)||!timingSafeEqual(Buffer.from(host.auth,'hex'),createHash('sha256').update(token).digest())||!item||!hex(item.id,32)||!r.players.every(p=>p.ready&&hex(item.acks[p.id],64)))error('Solo l’host originale può recuperare questa stanza',403);
  for(const p of r.players){p.last=null;p.snapshot=null;p.capStatus=null;p.checkpointReady=false;p.restoreReady=null;}
  // Restored rooms remain locked until every original player applies their matching local checkpoint.
  r.checkpoints={history:[item],pending:null,last:now,restore:{id:randomBytes(16).toString('hex'),checkpoint:item.id,phase:'prepare',prepared:{},applied:{}}};host.last=now;delete r.suspended;for(const p of r.players)p.resumeLobby=false;r.recoveryRequired=true;
  return {room:r,host};
 }
 return {seal,open};
}
