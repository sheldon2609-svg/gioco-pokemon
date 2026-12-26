import test from 'node:test';
import assert from 'node:assert/strict';
import {ds,foe,event,y,x} from './tracker226-fixture.mjs';

for(const zx of [false,true])for(const side of [0,1]){
 test('22.7 Nero 2 holds verified capture until ownership '+side+' ZX='+zx,()=>{
  const f=ds('Nero 2',zx),id=[f.a,f.b][side];
  const e=event(foe);f.send(side,[],e);
  e.battle=false;e.wild=false;e.opponents=[];e.encounters[0].capturePending=true;
  const t=f.send(side,[],e).manualTracker;
  assert.equal(t.active[id]?.id,foe.id);
  assert.throws(()=>f.command(0,'loseLive',{resolveMissing:true}));
  const held=f.caught(side,y,foe.id).manualTracker;
  assert.equal(held.finished[id],'caught');assert.equal(held.lostAttempts.length,0);
  f.send(1-side,[],event(x));f.caught(1-side,x,x.id);
  assert.equal(f.confirm().manualTracker.pairs.length,1);
 });
}
