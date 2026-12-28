import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {open,games} from './tracker230-fixture.mjs';
const visit=(i,round=1)=>(round*10+i).toString(16).padStart(32,'0');
for(const game of games)for(const zx of [false,true])for(const size of [2,3]){
 test(game+' '+(zx?'random':'classica')+' '+size+' · lobby host-only, checkpoint and repeated visit',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nx-resume-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const f=open(game,zx,join(dir,'rooms.json'),size,true),seats=f.ids.map((_,i)=>i),initial=f.start;
  const cp=(i,command,data={})=>f.call(i,'checkpoint',{command,...data});
  const proof=i=>({sha:f.shas[i],digest:String(i+1).repeat(64)});
  for(const i of seats)f.sync(i,{consoleOpen:true,checkpointReady:true});
  const id=cp(0,'request').checkpoints.pending.id;
  for(const i of seats)cp(i,'ack',{id,...proof(i)});
  const first=f.sync(1,{consoleOpen:false,resumeVisit:visit(1)});
  assert.equal(first.resumeLobby.waiting,true);
  assert.equal(first.resumeLobby.ready,1);assert.equal(first.rom,f.shas[1]);assert.equal(first.runId,initial.runId);
  assert.throws(()=>cp(1,'resume-request'),/Solo l’host/);
  assert.throws(()=>cp(0,'resume-request'),/Attendi tutti/);
  for(const i of seats)f.sync(i,{consoleOpen:false,resumeVisit:visit(i)});
  assert.equal(f.sync(0,{consoleOpen:false,resumeVisit:visit(0)}).resumeLobby.ready,size);
  // Disconnect and stale presence cannot authorize reopening.
  f.call(size-1,'leave');assert.throws(()=>cp(0,'resume-request'),/Attendi tutti/);
  f.sync(size-1,{consoleOpen:false,resumeVisit:visit(size-1)});
  // Relay restart must keep the waiting phase and reset readiness.
  f.reload();assert.throws(()=>cp(0,'resume-request'),/Attendi tutti/);
  for(const i of seats)f.sync(i,{consoleOpen:false,resumeVisit:visit(i)});
  const opened=cp(0,'resume-request');
  assert.equal(opened.resumeLobby.waiting,false);assert.equal(opened.checkpoints.restore.checkpoint,id);assert.equal(opened.checkpoints.restore.phase,'prepare');
  assert.equal(opened.runId,initial.runId);assert.deepEqual(opened.config,initial.config);assert.equal(opened.rareCandyEnabled,true);assert.equal(opened.levelCap.enabled,true);
  const tx=opened.checkpoints.restore.id;
  for(const i of seats){const v=f.sync(i,{consoleOpen:false,resumeVisit:visit(i)});assert.equal(v.resumeLobby.waiting,false);assert.equal(v.rom,f.shas[i]);assert.equal(v.checkpoints.restore.id,tx);}
  for(const command of ['restore-prepared','restore-applied'])for(const i of seats)cp(i,command,{id:tx,...proof(i)});
  assert.throws(()=>cp(1,'restore-release',{id:tx}));for(const i of seats)f.sync(i,{consoleOpen:true,restoreReady:tx});
  const released=cp(0,'restore-release',{id:tx});assert.equal(released.checkpoints.restore.phase,'released');
  f.restore(tx);
  // A genuinely new visit, rather than a retry of the old one, creates a new hold.
  for(const i of seats)f.sync(i,{consoleOpen:false,resumeVisit:visit(i,2)});
  const reopened=cp(0,'resume-request');assert.notEqual(reopened.checkpoints.restore.id,tx);assert.equal(reopened.checkpoints.restore.checkpoint,id);
 });
}
test('no checkpoint: host must authorize, same run and ROM; stale/lobby-only client cannot proceed',()=>{
 const f=open('Smeraldo',false,null,2);const cp=(i)=>f.call(i,'checkpoint',{command:'resume-request'});
 f.sync(0,{consoleOpen:false,resumeVisit:visit(0)});
 assert.throws(()=>f.sync(1,{consoleOpen:false}),/Aggiorna il client/);
 assert.throws(()=>cp(0),/Attendi tutti/);
 f.sync(1,{consoleOpen:false,resumeVisit:visit(1)});
 f.tick(8001);assert.throws(()=>cp(0),/Attendi tutti/);
 for(const i of [0,1])f.sync(i,{consoleOpen:false,resumeVisit:visit(i)});
 const r=cp(0);assert.equal(r.runId,f.start.runId);assert.equal(r.rom,f.start.rom);assert.equal(r.resumeLobby.waiting,false);
});
test('suspended room uses same checkpoint and cannot reopen early',()=>{
 const f=open('Rosso Fuoco',false,null,2),cp=(i,command,data={})=>f.call(i,'checkpoint',{command,...data});
 for(const i of [0,1])f.sync(i,{consoleOpen:true,checkpointReady:true});
 const id=cp(0,'suspend-request').checkpoints.pending.id;
 for(const i of [0,1])cp(i,'ack',{id,sha:f.shas[i],digest:String(i+1).repeat(64)});
 f.sync(0,{consoleOpen:false,resumeVisit:visit(0)});assert.throws(()=>cp(0,'resume-request'),/Attendi tutti/);
 f.sync(1,{consoleOpen:false,resumeVisit:visit(1)});const r=cp(0,'resume-request');
 assert.equal(r.suspended,null);assert.equal(r.checkpoints.restore.checkpoint,id);assert.equal(r.resumeLobby.waiting,false);
});
