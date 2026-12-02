import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {writeRooms} from '../multiplayer/room-store.mjs';
test('durable store replaces archive and cleans temporary files',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nx30-'));try{const file=path.join(dir,'rooms.json');writeRooms(file,[{code:'a'}]);writeRooms(file,[{code:'b'}]);assert.deepEqual(JSON.parse(fs.readFileSync(file)),{version:1,rooms:[{code:'b'}]});assert.deepEqual(fs.readdirSync(dir),['rooms.json']);assert.throws(()=>writeRooms(file,[{bad:1n}]));assert.equal(JSON.parse(fs.readFileSync(file)).rooms[0].code,'b');assert.deepEqual(fs.readdirSync(dir),['rooms.json']);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
