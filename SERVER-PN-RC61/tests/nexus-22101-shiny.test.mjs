import test from 'node:test';
import assert from 'node:assert/strict';
import {open,games} from './tracker229-fixture.mjs';

for(const game of games)for(const zx of [false,true]){
 test('22.10.1 '+game+' ZX='+zx+' · guest owner closes failed Shiny',()=>{
  const f=open(game,zx);f.enable();
  const a=f.mon(1),b=f.mon(2,7,'water');f.emit(1,a);
  const pairId=f.cmd(1,'markShiny',{encounterId:a.id}).shinyBonus.current.id;
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId}),/non è ancora fallita/);
  f.emit(0,b);f.emit(0,b,'caught');f.emit(1,{...a,hp:0},'ko');
  assert.equal(f.sync(1).shinyBonus.current.failed,true);
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId:'stale'}),/non più attiva/);
  const done=f.cmd(1,'loseShiny',{pairId});
  assert.equal(done.shinyBonus.current,null);
  assert.equal(f.sync(0).shinyBonus.current,null);
  assert.deepEqual(done.manualTracker.routes,{});
  assert.equal(done.manualTracker.lostAttempts.length,0);
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId}));
 });
 test('22.10.1 '+game+' ZX='+zx+' · permission limits and explicit abandonment',()=>{
  const f=open(game,zx);f.enable();
  const a=f.mon(1),b=f.mon(2,7,'water');f.emit(0,a);
  let pairId=f.cmd(0,'markShiny',{encounterId:a.id}).shinyBonus.current.id;
  f.emit(0,a,'fled');
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId}),/host/);
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId,abandon:true}),/host/);
  assert.equal(f.cmd(0,'loseShiny',{pairId}).shinyBonus.current,null);
  const c=f.mon(3);f.emit(1,c);
  pairId=f.cmd(1,'markShiny',{encounterId:c.id}).shinyBonus.current.id;
  assert.equal(f.cmd(1,'loseShiny',{pairId,abandon:true}).shinyBonus.current,null);
  const d=f.mon(4);f.emit(1,d);pairId=f.cmd(1,'markShiny',{encounterId:d.id}).shinyBonus.current.id;
  f.emit(0,b);f.emit(0,b,'caught');f.emit(1,d,'caught');
  assert.equal(f.sync(1).shinyBonus.ready,true);
  assert.throws(()=>f.cmd(1,'confirmShiny',{pairId}),/host/);
  assert.throws(()=>f.cmd(1,'loseShiny',{pairId,abandon:true}),/Catture già rilevate/);
  assert.equal(f.cmd(0,'confirmShiny',{pairId}).shinyBonus.current,null);
 });
}
