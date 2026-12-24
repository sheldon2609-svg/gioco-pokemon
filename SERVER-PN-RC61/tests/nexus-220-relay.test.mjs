import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,renameSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRelay} from '../multiplayer/relay.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const caps={classicSoulLinkClient:1,runClient:1,rareCandyClient:1};
function room(file=null,mixed=false){
 let relay=createRelay({file});
 const h=relay.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,name:'A',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const code=h.room.code,g=relay.execute('join',{code,name:'B',protocol,engineHash});
 const call=(i,op,data={})=>relay.execute(op,{code,token:[h,g][i].token,...data}).room;
 call(0,'sync',caps);call(1,'sync',{...caps,runClient:mixed?0:1});
 const c=call(0,'configure',{config:{game:'Smeraldo',baseSha,protocol,engineHash,mode:'classic'}}).config;
 for(const i of [0,1])call(i,'ready',{sha:baseSha,baseSha,crc:'a0aec80a',engineHash,fingerprint:c.fingerprint});
 const initial=call(0,'start');
 const sync=(i,id=initial.runId)=>call(i,'sync',{...caps,runId:id,consoleOpen:true});
 const loss=(i=0,id=initial.runId)=>call(i,'sync',{...caps,runId:id,consoleOpen:true,wipe:{confirmed:true,count:1,sha:baseSha,epoch:null,runId:id}});
 const cmd=(i,command='finish',id=initial.runId)=>call(i,'run',{command,runId:id,closed:true});
 return {initial,sync,loss,cmd,call,reload:()=>{relay=createRelay({file})}};
}
test('22.0 relay waits for both compatible clients in a mixed room',()=>{
 const {initial,loss,sync}=room(null,true);
 assert.equal(initial.runId,null);assert.equal(loss().defeat,null);
 const next=sync(1);assert.ok(next.runId);assert.ok(loss(0,next.runId).defeat);
});
test('22.0 simultaneous KOs, stale replay and duplicate completion preserve one decision per player',()=>{
 const {initial,loss,sync,cmd,call}=room();
 assert.deepEqual(loss(0).defeat,loss(1).defeat);
 assert.throws(()=>call(0,'run',{runId:initial.runId,command:'finish'}),/Chiusura/);
 assert.equal(cmd(1).defeat.finished.length,1);assert.equal(cmd(1).defeat.finished.length,1);
 assert.throws(()=>cmd(0,'restart'),/Attendi/);cmd(0);
 const fresh=cmd(0,'restart');assert.equal(fresh.restart,true);
 assert.throws(()=>cmd(0,'restart'),/altra run/);
 assert.throws(()=>cmd(1,'cancel-restart',fresh.runId),/host/);
 assert.equal(cmd(0,'cancel-restart',fresh.runId).restart,false);
 assert.equal(sync(0).runId,fresh.runId);
 assert.equal(loss(1).defeat,null);
});
test('22.0 persistent relay resumes a pending choice and clean restart after process replacement',t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'nx22-relay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const {initial,loss,sync,cmd,reload}=room(path.join(dir,'rooms.json'));
 loss();cmd(1);reload();
 assert.equal(sync(0).runId,initial.runId);assert.equal(sync(1).defeat.finished.length,1);
 cmd(0);const next=cmd(0,'restart');reload();
 const check=sync(1,next.runId);assert.equal(check.runSlot,next.runId);assert.equal(check.restart,true);
 assert.deepEqual(check.checkpoints.history,[]);assert.equal(check.defeat,null);
});
test('22.0 failed room store never acknowledges unsaved defeat or advances a pending decision',t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'nx22-relay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'store','rooms.json');
 const {loss,sync,cmd}=room(file);
 const block=()=>{renameSync(path.dirname(file),path.join(dir,'temp'));writeFileSync(path.dirname(file),'test')};
 const restore=()=>{unlinkSync(path.dirname(file));renameSync(path.join(dir,'temp'),path.dirname(file))};
 block();assert.throws(()=>loss());restore();assert.equal(sync(1).defeat,null);
 loss();block();assert.throws(()=>cmd(1));restore();assert.deepEqual(sync(0).defeat.finished,[]);
 cmd(0);cmd(1);block();assert.throws(()=>cmd(0,'restart'));restore();assert.equal(sync(0).defeat.finished.length,2);
});
