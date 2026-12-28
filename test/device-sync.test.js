'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {deviceSync}=require('../scripts/device-sync.js');
test('account copy round trips private Unicode, without storing a passphrase or a plain title',async()=>{
 const manager=deviceSync();
 const state={tasks:[{title:'Synthetic sample 🕒'}],note:'مطالعہ',long:'é'.repeat(44000)};
 const phrase=crypto.randomUUID();
 const payload=await manager.seal(state,phrase);
 assert.notEqual(await manager.seal(state,phrase),payload);
 assert.deepEqual(await deviceSync().unseal(payload,phrase),state);
 const body=Buffer.from(payload,'base64').toString();
 assert.ok(!body.includes(phrase)&&!body.includes('Synthetic sample'));
 await assert.rejects(manager.unseal(payload,crypto.randomUUID()),/unlock/);
});
test('oversize and invalid data never produce a sync update',async()=>{
 const manager=deviceSync();
 await assert.rejects(manager.seal({},'weak'),/phrase/);
 await assert.rejects(manager.seal({note:'a'.repeat(1124901)},crypto.randomUUID()),/large/);
 await assert.rejects(manager.unseal('bad',crypto.randomUUID()),/bad/);
});
