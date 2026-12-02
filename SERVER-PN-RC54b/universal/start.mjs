import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import startup from '../desktop/startup.cjs';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
try{
 const {port,playerPort,origin,reuse}=await startup.selectLocalPorts({root,id:startup.installationId(root)});
 startup.rememberPort(root,port);
 if(reuse){console.log('PokéNexus già in esecuzione: '+origin);if(process.platform==='win32'&&!process.argv.includes('--no-browser'))spawn('cmd.exe',['/d','/c','start','',origin],{windowsHide:true,stdio:'ignore'}).unref();}
 else{const p=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),...(process.argv.includes('--no-browser')?['--no-browser']:[])],{stdio:'inherit',env:{...process.env,NEXUS_LOCAL_PORT:String(port),NEXUS_PLAYER_PORT:String(playerPort)}});p.on('exit',code=>{process.exitCode=code??0});p.on('error',e=>{console.error(e.message);process.exitCode=1});process.on('SIGINT',()=>p.kill('SIGINT'));process.on('SIGTERM',()=>p.kill('SIGTERM'));}
}catch(e){console.error(e.message);process.exitCode=1;}
