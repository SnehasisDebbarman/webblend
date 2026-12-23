import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createObject, starter, validateProject, SceneHistory, restore, save, STORAGE_KEY, MAX_OBJECTS} from '../src/model.ts';
test('starter is valid, independent and uses unique IDs',()=>{
  const a=starter(), b=starter();
  assert.deepEqual(validateProject(a),a);
  a.objects[0].position[0]=99;
  assert.notEqual(a.objects[0].position[0],b.objects[0].position[0]);
});
test('adding, editing, undo and redo maintain the full scene',()=>{
  const h=new SceneHistory(starter());const p=h.project;const o=createObject('torus','test-torus');p.objects.push(o);
  assert.equal(h.commit(p),true);assert.equal(h.update(o.id,{scale:[2,2,2]}),true);
  assert.deepEqual(h.project.objects.at(-1)?.scale,[2,2,2]);
  assert.equal(h.undo(),true);assert.deepEqual(h.project.objects.at(-1)?.scale,[1,1,1]);
  assert.equal(h.undo(),true);assert.equal(h.project.objects.length,3);assert.equal(h.redo(),true);
  assert.equal(h.project.objects.at(-1)?.id,o.id);
});
test('new edit clears redo and history limit stays bounded',()=>{
  const h=new SceneHistory(starter(),2);
  for(let i=0;i<4;i++)assert.equal(h.commit({...h.project,name:'Scene '+i}),true);
  assert.equal(h.undo(),true);assert.equal(h.undo(),true);assert.equal(h.undo(),false);
  h.commit({...h.project,name:'New branch'});assert.equal(h.canRedo,false);
});
test('no-op commits do not create history and snapshots cannot mutate state',()=>{
  const h=new SceneHistory(starter());assert.equal(h.commit(h.project),false);assert.equal(h.canUndo,false);
  const p=h.project;p.objects[0].scale[0]=99;assert.notEqual(h.project.objects[0].scale[0],99);
});
test('malformed projects cannot replace valid state',()=>{
  const h=new SceneHistory(starter());
  for(const bad of [
    {...starter(),version:999},
    {...starter(),objects:[null]},
    {...starter(),objects:[...starter().objects,starter().objects[0]]},
    {...starter(),objects:[{...createObject('cube'),scale:[0,1,1]}]},
    {...starter(),objects:[{...createObject('cube'),position:[NaN,1,1]}]},
    {...starter(),objects:[{...createObject('cube'),color:'not a color'}]},
    {...starter(),objects:Array(MAX_OBJECTS+1).fill(createObject('cube'))}
  ]) assert.throws(()=>h.commit(bad as never));
  assert.deepEqual(h.project,starter());
});
test('storage round trip is lossless and corruption reports a warning',()=>{
  const data=new Map<string,string>();
  const fake={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
  assert.equal(restore(fake).recovered,false);save(fake,starter());assert.deepEqual(restore(fake).project,starter());
  assert.equal(restore(fake).recovered,true);data.set(STORAGE_KEY,'invalid json');assert.ok(restore(fake).warning);assert.equal(data.get(STORAGE_KEY),'invalid json');
});
test('storage errors are surfaced and inaccessible storage has fallback',()=>{
  assert.throws(()=>save({setItem(){throw Error('quota');}},starter()));
  assert.ok(restore({getItem(){throw Error('disabled');}}).warning);
});

import {createMeshAsset,blank} from '../src/model.ts';
function meshFixture(){
  const a=createMeshAsset(new Float32Array([0,0,0,1,0,0,0,1,0]),new Float32Array([0,0,1,0,0,1,0,0,1]),new Uint32Array([0,1,2]));
  const o=createObject('mesh','mesh-1');o.assetId='asset-1';
  return {...blank(),objects:[o],assets:{'asset-1':a}};
}
test('v1 scenes migrate losslessly to v2',()=>{
  const scene=starter();const legacy={version:1,name:scene.name,objects:scene.objects};
  assert.deepEqual(validateProject(legacy),scene);
});
test('imported mesh assets persist, share immutable data across edits and prune when deleted',()=>{
  const p=meshFixture(),h=new SceneHistory(p);
  const a=h.project.assets['asset-1'];assert.ok(Object.isFrozen(a));
  h.update('mesh-1',{color:'#112233'});assert.equal(h.project.assets['asset-1'],a);
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(h.project))),h.project);
  assert.ok(h.commit(blank()));assert.deepEqual(h.project.assets,{});h.undo();assert.equal(h.project.assets['asset-1'],a);
});
test('missing or corrupted mesh assets are rejected without changing history',()=>{
  const p=meshFixture(),h=new SceneHistory(p);
  assert.throws(()=>h.commit({...p,assets:{}}),/Missing mesh/);
  const asset=p.assets['asset-1'];
  assert.throws(()=>h.commit({...p,assets:{'asset-1':{...asset,position:'not a mesh'}}}),/Invalid mesh/);
  assert.throws(()=>createMeshAsset(new Float32Array([0,0,0,1,0,0,0,1,0]),new Float32Array([0,0,1,0,0,1,0,0,1]),new Uint32Array([0,1,9])),/geometry/);
  assert.deepEqual(h.project,p);
});
