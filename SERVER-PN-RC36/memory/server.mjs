import http from 'node:http';
import net from 'node:net';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import fs from 'node:fs/promises';
import {decodeSnapshot,CRC} from './emerald.mjs';
import {createWildTracker} from './wild.mjs';
import {createEventTracker} from './events.mjs';
export const MONITOR_PORT=18766,TELEMETRY_PORT=18767;
export function createMemoryBridge({token=randomBytes(24).toString('hex'),now=Date.now,monitorPort=MONITOR_PORT,telemetryPort=TELEMETRY_PORT,overlay=null,sharedKo=null}={}){
 if(!/^[a-f0-9]{48}$/.test(token))throw Error('Token non valido');
 let snapshot=null,last=0,events=[],owner=null,allowedCrc=CRC,activeToken=token,nativeMode=false;const tracker=createEventTracker(),wildTracker=createWildTracker();const connections=new Set();
 const fresh=()=>owner!==null&&snapshot!==null&&now()-last<3000;
 function reset(){snapshot=null;last=0;events=[];tracker.reset();wildTracker.reset();}
 const tcp=net.createServer(s=>{
  if(connections.size>=8){s.destroy();return;}connections.add(s);s.setTimeout(5000,()=>s.destroy());s.setEncoding('utf8');let buf='';
  s.on('error',()=>{});s.on('close',()=>{connections.delete(s);if(owner===s){owner=null;reset();}});
  s.on('data',data=>{buf+=data;if(buf.length>512000){s.destroy();return;}let i;while((i=buf.indexOf('\n'))!==-1){const line=buf.slice(0,i);buf=buf.slice(i+1);try{
   if(line.length>72000)throw Error('Pacchetto troppo grande');const p=JSON.parse(line);if(typeof p.token!=='string'||p.token.length!==activeToken.length||!timingSafeEqual(Buffer.from(p.token),Buffer.from(activeToken)))throw Error('Token non valido');
   if(owner&&owner!==s)throw Error('Una partita è già connessa');if(p.crc!==allowedCrc)throw Error("CRC non autorizzato");let next;try{next=decodeSnapshot(p,allowedCrc);}catch{reset();continue;}
   if(owner!==s||!fresh()||snapshot&&next.frame<=snapshot.frame)reset();owner=s;
   events=[...events,...tracker.update(next)].slice(-30);const wild=wildTracker.update(next);if(wild!==undefined)next.wild=wild;snapshot=next;last=now();
   if(!nativeMode&&p.sharedKo===true&&allowedCrc===CRC){if(s.writableLength>4096){s.destroy();return;}s.write(sharedKo?.line(next)??'KO|'+next.frame+'\n');}
   else if(!nativeMode&&p.overlay===true){if(s.writableLength>4096){s.destroy();return;}s.write(overlay?.line(next)??'PNX\n');}
  }catch{ s.destroy();return; }}});
 });
 async function prepareNative(crc){if(!/^[a-f0-9]{8}$/.test(crc))throw Error('CRC non valido');for(const s of connections)s.destroy();owner=null;reset();activeToken=randomBytes(24).toString('hex');allowedCrc=crc;nativeMode=true;return (await fs.readFile(new URL('./emerald.lua',import.meta.url),'utf8')).replace('__TOKEN__',activeToken).replace('local CRC = "1f1c08fb"',`local CRC = "${crc}"`).replace('local PORT = 18767',`local PORT = ${tcp.address()?.port||telemetryPort}`);}
 function releaseNative(){if(!nativeMode)return;for(const s of connections)s.destroy();owner=null;reset();activeToken=token;allowedCrc=CRC;nativeMode=false;}
 const assets={'/':'monitor.html','/monitor.mjs':'monitor.mjs','/monitor.css':'monitor.css','/species.json':'species.json'};
 const httpServer=http.createServer(async(req,res)=>{
  if(req.headers.host!==`127.0.0.1:${monitorPort}`||req.method!=='GET'){res.writeHead(403);res.end();return;}
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  try{if(req.url==='/api/snapshot'){res.writeHead(200,{...headers,'Content-Type':'application/json'});const active=fresh();res.end(JSON.stringify({connected:active,snapshot:active?snapshot:null,events:active?events:[]}));return;}
   if(/^\/bridge\.lua(?:\?crc=[a-f0-9]{8}(?:&overlay=1)?|\?overlay=1|\?sharedko=1)?$/.test(req.url)){if(nativeMode){res.writeHead(409,headers);res.end('Usa lo script generato per la partita nativa.');return;}const params=new URL(req.url,'http://127.0.0.1').searchParams;const requested=params.get('crc')||CRC;if(owner&&requested!==allowedCrc){res.writeHead(409,headers);res.end('Chiudi la partita prima di cambiare ROM.');return;}allowedCrc=requested;let code=(await fs.readFile(new URL('./emerald.lua',import.meta.url),'utf8')).replace('__TOKEN__',token).replace('local CRC = "1f1c08fb"',`local CRC = "${allowedCrc}"`).replace('local PORT = 18767',`local PORT = ${tcp.address()?.port||telemetryPort}`);if(params.get('sharedko')==='1'){code=code.replace('local ENABLE_SHARED_KO = false','local ENABLE_SHARED_KO = true');code=(await fs.readFile(new URL('./shared-ko.lua',import.meta.url),'utf8'))+'\n'+code;}if(params.get('overlay')==='1'){code=code.replace('local ENABLE_OVERLAY = false','local ENABLE_OVERLAY = true');code=(await fs.readFile(new URL('./overlay.lua',import.meta.url),'utf8'))+'\n'+code;}res.writeHead(200,{...headers,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="PokeNexus-Emerald.lua"'});res.end(code);return;}
   if(!Object.hasOwn(assets,req.url)){res.writeHead(404,headers);res.end();return;}const f=assets[req.url],type=f.endsWith('.html')?'text/html':f.endsWith('.mjs')?'application/javascript':f.endsWith('.json')?'application/json':'text/css';res.writeHead(200,{...headers,'Content-Type':type+'; charset=utf-8'});res.end(await fs.readFile(new URL(f,import.meta.url)));
  }catch{if(!res.headersSent)res.writeHead(500,headers);res.end();}
 });
 return {tcp,httpServer,prepareNative,releaseNative,getSnapshot(){const active=fresh();return {connected:active,snapshot:active?snapshot:null,events:active?events:[]};},start(){tcp.listen(telemetryPort,'127.0.0.1');httpServer.listen(monitorPort,'127.0.0.1');},close(){for(const s of connections)s.destroy();tcp.close();httpServer.close();}};
}
