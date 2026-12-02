import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import path from 'node:path';
import fs from 'node:fs/promises';
export function makeControls(root,engine,jar){
 let proc=null,pending=null,busy=false;
 function stop(reason){const p=proc;proc=null;if(p)p.kill();if(pending){const f=pending;pending=null;clearTimeout(f.timer);f.reject(Error(reason));}}
 function reply(timeout){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>stop('Tempo massimo superato: riapri la ROM per ripristinare il motore.'),timeout);pending={resolve,reject,timer};});}
 async function start(){if(proc)return;const cfg=path.join(engine,'config.ini');try{await fs.writeFile(cfg,'firststart=4.6.1\ncheckedcustomnames172=true\nshowinvalidrompopup=false\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
  const p=spawn('java',['-Xmx4096m','-Dfile.encoding=UTF-8','-cp',[path.join(root,'universal','java'),jar].join(path.delimiter),'NexusControls'],{cwd:engine,windowsHide:true,stdio:['pipe','pipe','pipe']});proc=p;let err='';p.stderr.on('data',d=>{err=(err+d.toString()).slice(-4000)});p.stdin.on('error',()=>{});p.on('error',e=>{if(proc===p)stop(e.message)});p.on('exit',code=>{if(proc===p)stop(`Motore ZX chiuso (${code}). ${err.slice(-500)}`)});createInterface({input:p.stdout}).on('line',line=>{if(proc!==p||!pending)return;const f=pending;pending=null;clearTimeout(f.timer);f.resolve(line);});const ready=await reply(30000);if(ready!=='READY'){stop('Avvio ZX non riuscito');throw Error('Avvio ZX non riuscito');}}
 async function command(op,args=[]){if(busy)throw Error('Operazione già in corso.');busy=true;try{await start();const request=[op,...args.map(v=>Buffer.from(String(v),'utf8').toString('base64'))].join('\t')+'\n';const promise=reply(op==='run'?600000:120000);proc.stdin.write(request);const line=await promise;const result=JSON.parse(line);if(result.error)throw Error(result.error);return result;}finally{busy=false;}}
 return {command,stop,get busy(){return busy;}};
}
