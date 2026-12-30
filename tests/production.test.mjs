import test from 'node:test';
import assert from 'node:assert/strict';
import {fromTemplate,newScene,sceneIdentity,readyTake,moveScene,projectStats,sceneCaptions,transcript} from '../lib/production.mjs';
test('templates produce independent scenes and preserve selected defaults',()=>{
  const p=fromTemplate('podcast',{voice:'v123',language:'sw',model:'voxcpm'});
  assert.equal(p.scenes.length,4);assert.equal(new Set(p.scenes.map(s=>s.id)).size,4);
  assert.ok(p.scenes.every(s=>s.voice_id==='v123'&&s.language==='sw'&&s.model_id==='voxcpm'));
});
const scene=newScene('Intro','Hello there','voice','en','chatterbox','scene-a');
const take={id:'take',status:'done',script:'Hello there',voice_id:'voice',language:'en',seconds:2.5};
const done={...scene,take:{id:'take',identity:sceneIdentity(scene)}};
test('only a matching finished take is ready; editing text, voice, language or model invalidates it',()=>{
  assert.equal(readyTake(done,take),true);
  for(const patch of [{script:'Changed'},{language:'sw'},{voice_id:'other'},{model_id:'pocket'}])
    assert.equal(readyTake({...done,...patch},take),false);
  assert.equal(readyTake(done,{...take,status:'deleted'}),false);
  assert.equal(readyTake(done,null),false);
});
test('scene reordering is immutable and safe at boundaries',()=>{
  const a=[1,2,3];assert.deepEqual(moveScene(a,1,1),[1,3,2]);assert.deepEqual(a,[1,2,3]);assert.equal(moveScene(a,0,-1),a);
});
test('project export duration and SRT respect pauses and do not add a trailing pause',()=>{
  const b={...done,id:'scene-b',pause:3};
  const takes=new Map([['take',take]]);
  assert.deepEqual(projectStats([done,b],takes),{ready:2,characters:22,seconds:5.5});
  assert.match(sceneCaptions([done,b],takes),/00:00:00,000 --> 00:00:02,500/);
  assert.match(sceneCaptions([done,b],takes),/00:00:03,000 --> 00:00:05,500/);
  assert.throws(()=>sceneCaptions([{...done,script:'Stale'}],takes),/current saved take/);
  assert.match(transcript({title:'My project',scenes:[done]}),/My project\n\nIntro\nHello there/);
});
