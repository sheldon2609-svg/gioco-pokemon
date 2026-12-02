import {onlineSettings} from './online.mjs';
import {createHmac} from 'node:crypto';
import {isIPv4} from 'node:net';
import {PORT} from './relay.mjs';
export function privateHost(host){if(typeof host!=='string'||!isIPv4(host))return false;const [a,b]=host.split('.').map(Number);return a===10||a===192&&b===168||a===172&&b>=16&&b<=31||host==='127.0.0.1';}
export function projectTelemetry(data,token){
 if(!data?.connected||!data.snapshot||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return {snapshot:null,events:[]};
 const s=data.snapshot;const anonymize=id=>createHmac('sha256',token).update(id).digest('hex');
 const party=s.party.map(m=>({id:anonymize(m.id),species:m.species,level:m.level,hp:m.hp,maxHp:m.maxHp,egg:m.egg}));
 const events=(data.events||[]).slice(-30).map(e=>({key:anonymize(JSON.stringify([s.crc,e.frame,e.type,e.id??null,e.species??null,e.previous??null,e.metLocation??null])),type:e.type,frame:e.frame,id:e.id?anonymize(e.id):null,species:e.species??null,metLocation:e.metLocation??null,previous:e.previous??null}));
 return {snapshot:{crc:s.crc,frame:s.frame,battle:s.battle,map:s.map,party,...(Object.hasOwn(s,'wild')?{wild:s.wild?{section:s.wild.section,species:s.wild.species,id:anonymize(s.wild.id)}:null}:{}),...(s.bossFlags!=null?{bossFlags:s.bossFlags}:{})},events};
}
export async function relayRequest(input,getMemory,fetcher=fetch,env=process.env){
 const {host,op,data}=input||{};const online=host==='online'?onlineSettings(env):null;if(!online&&!privateHost(host))throw Error('Usa un IPv4 privato oppure online (relay configurato).');
 if(!['ping','create','configure','rules','join','sync','ready','reseed','start','leave','close','soul','checkpoint'].includes(op)||!data||typeof data!=='object')throw Error('Comando multiplayer non valido');
 let outgoing={...data};if(op==='sync'){delete outgoing.snapshot;delete outgoing.events;Object.assign(outgoing,data.share===true?projectTelemetry(getMemory(),data.token):{snapshot:null,events:[]});delete outgoing.share;delete outgoing.integrated;delete outgoing.overlay;delete outgoing.sharedKo;}
 const request=timeout=>fetcher(online?.url??`http://${host}:${PORT}/v1`,{method:'POST',headers:{'Content-Type':'application/json','x-pokenexus-relay':'1',...(online?{'x-pokenexus-access':online.key}:{})},body:JSON.stringify({op,data:outgoing}),redirect:'error',signal:AbortSignal.timeout(timeout)}).catch(e=>{const code=e.cause?.code||e.name;const label=['ENOTFOUND','EAI_AGAIN'].includes(code)?'Indirizzo del server non trovato':code==='ECONNREFUSED'?'Server non in ascolto':String(code).includes('CERT')?'Certificato HTTPS non valido':code==='TimeoutError'||code==='AbortError'?'Tempo di connessione scaduto':'Relay non raggiungibile';throw Error(label+'. Controlla con il gestore che il server e la rete autorizzata siano disponibili.');});
 // Only retry the read-only ping. Never replay a create/join mutation on a timeout.
 const warming=online&&op==='ping';const deadline=Date.now()+90000;let r=await request(warming?90000:online?15000:3500);
 while(warming&&[502,503,504].includes(r.status)&&Date.now()+3000<deadline){await r.body?.cancel();await new Promise(resolve=>setTimeout(resolve,3000));r=await request(Math.max(1,deadline-Date.now()));}
 const text=await r.text();if(text.length>1000000)throw Error('Risposta relay troppo grande');let result;try{result=JSON.parse(text);}catch{throw Error(`Il server non ha risposto come relay PokéNexus (HTTP ${r.status}).`);}if(!r.ok)throw Error(result.error||'Errore relay (HTTP '+r.status+')');return result;
}
