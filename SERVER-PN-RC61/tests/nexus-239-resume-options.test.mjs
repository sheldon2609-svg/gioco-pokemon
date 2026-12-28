import test from 'node:test';
import assert from 'node:assert/strict';
import {open,games} from './tracker230-fixture.mjs';
for(const game of games)for(const mode of [true,false])for(const size of [2,3]){
 test(game+' '+size+' '+(mode?'random':'classic')+' · host changes only cap/candy on resume, release retains settings',()=>{
 const f=open(game,mode,null,size,false),seats=f.ids.map((_,i)=>i);
 const cp=(i,command,data={})=>f.call(i,'checkpoint',{command,...data});
 const proof=i=>({sha:f.shas[i],digest:String(i+1).repeat(64)});
 for(const i of seats)f.sync(i,{consoleOpen:true,checkpointReady:true});
 const id=cp(0,'request').checkpoints.pending.id;
 for(const i of seats)cp(i,'ack',{id,...proof(i)});
 const lobby=(i,n=1)=>f.sync(i,{consoleOpen:false,resumeVisit:String(i+n).repeat(32)});
 const opt=(option,enabled,revision,limit=null,i=0,n=1)=>cp(i,'resume-options',{visit:String(i+n).repeat(32),option,enabled,revision,limit});
 assert.throws(()=>opt('levelCap',true,0,9));lobby(0);
 assert.throws(()=>opt('levelCap',true,0,9),/Attendi/);
 for(const i of seats)lobby(i);
 assert.throws(()=>opt('rareCandy',true,0,null,1),/host/);
 assert.throws(()=>opt('sharedPrimary',true,0),/Opzione/);
 assert.throws(()=>opt('levelCap',true,0,101),/livello/);
 assert.throws(()=>opt('rareCandy',true,0,null,0,4),/Attendi/);
 assert.throws(()=>f.call(0,'tracker',{action:'rareCandy',enabled:true}));
 assert.equal(opt('rareCandy',true,0).rareCandyEnabled,true);
 assert.throws(()=>opt('rareCandy',false,0),/aggiornate/);
 assert.equal(opt('levelCap',true,1,18).levelCap.limit,18);
 for(const i of seats){const s=lobby(i);assert.equal(s.rareCandyEnabled,true);assert.equal(s.levelCap.limit,18);assert.equal(s.rom,f.shas[i]);assert.deepEqual(s.config,f.start.config);}
 const restart=cp(0,'resume-request'),tx=restart.checkpoints.restore.id;
 assert.throws(()=>opt('rareCandy',false,2));
 for(const command of ['restore-prepared','restore-applied'])for(const i of seats)cp(i,command,{id:tx,...proof(i)});
 for(const i of seats)f.sync(i,{consoleOpen:true,restoreReady:tx});
 const live=cp(0,'restore-release',{id:tx});assert.equal(live.levelCap.limit,18);assert.equal(live.rareCandyEnabled,true);assert.equal(live.runId,f.start.runId);
 f.restore(tx);
 for(const i of seats)lobby(i,4);
 assert.equal(opt('rareCandy',false,2,null,0,4).rareCandyEnabled,false);
 assert.equal(opt('levelCap',false,3,null,0,4).levelCap.enabled,false);
 const tx2=cp(0,'resume-request').checkpoints.restore.id;
 for(const command of ['restore-prepared','restore-applied'])for(const i of seats)cp(i,command,{id:tx2,...proof(i)});
 for(const i of seats)f.sync(i,{consoleOpen:true,restoreReady:tx2});
 const done=cp(0,'restore-release',{id:tx2});assert.equal(done.levelCap.enabled,false);assert.equal(done.rareCandyEnabled,false);
 });
}
