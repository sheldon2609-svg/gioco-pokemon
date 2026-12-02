import fs from 'node:fs';
// The project relay is preconfigured. A trusted administrator supplies the private group key.
export const DEFAULT_RELAY_URL='https://gioco-pokemon.onrender.com';
export function onlineSettings(env=process.env){
 const value=env.POKENEXUS_RELAY_URL||DEFAULT_RELAY_URL, key=env.POKENEXUS_RELAY_KEY;
 if(!value||!key||!/^[a-f0-9]{64}$/i.test(key))throw Error('Server online configurato, ma manca una chiave di gruppo valida. Chiedi al gestore autorizzato il file relay-config.json.');
 let u;try{u=new URL(value);}catch{throw Error('URL relay non valido');}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!u.hostname)throw Error('Il relay deve essere un indirizzo HTTPS senza percorso.');
 return {url:new URL('/v1',u).href,key};
}
export function relayEnvironment(file,env=process.env){
 if(env.POKENEXUS_RELAY_URL||env.POKENEXUS_RELAY_KEY)return env;
 if(!fs.existsSync(file))return env;
 let v;try{const raw=fs.readFileSync(file,'utf8');if(raw.length>4096)throw Error();v=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('relay-config.json non valido. Chiedi il file corretto al gestore.');}
 if(!v||(v.url!==undefined&&typeof v.url!=='string')||typeof v.key!=='string')throw Error('relay-config.json incompleto.');
 const result={...env,POKENEXUS_RELAY_URL:v.url||DEFAULT_RELAY_URL,POKENEXUS_RELAY_KEY:v.key};onlineSettings(result);return result;
}
