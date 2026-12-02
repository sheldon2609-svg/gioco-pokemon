import {decodeSnapshot} from './emerald.mjs';
import {createEventTracker} from './events.mjs';
import {createWildTracker} from './wild.mjs';
// One local console session, kept in RAM only; no raw snapshots leave the PC.
export function createIntegratedMonitor({now=Date.now}={}){
 let identity=null,snapshot=null,last=0,events=[];const tracker=createEventTracker(),wild=createWildTracker();
 const clear=()=>{identity=null;snapshot=null;last=0;events=[];tracker.reset();wild.reset();};
 function ingest({session,code,sha,crc,packet}){if(typeof session!=='string'||!/^\d{1,20}$/.test(session)||!(code===null||/^[A-F0-9]{12}$/.test(code))||!/^[a-f0-9]{64}$/.test(sha)||!/^[a-f0-9]{8}$/.test(crc))throw Error('Identità console non valida');const id=JSON.stringify([session,code,sha,crc]);if(id!==identity?.id||now()-last>3000)clear();identity={id,session,code,sha,crc};if(packet===null){clear();return;}let next;try{next=decodeSnapshot(packet,crc);}catch(e){clear();throw e;}
 if(snapshot&&next.frame===snapshot.frame){last=now();return;}if(snapshot&&next.frame<snapshot.frame){events=[];tracker.reset();wild.reset();}
 events=[...events,...tracker.update(next)].slice(-30);const w=wild.update(next);if(w!==undefined)next.wild=w;snapshot=next;last=now();}
 function getSnapshot(code=undefined){const connected=!!snapshot&&now()-last<3000&&(code===undefined||identity?.code===code);return {connected,snapshot:connected?snapshot:null,events:connected?events:[]};}
 return {ingest,getSnapshot,clear};
}
