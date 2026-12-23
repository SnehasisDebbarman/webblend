import {test} from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {openProjectStore} from '../src/project-store.ts';
import {starter,STORAGE_KEY} from '../src/model.ts';
const local=()=>{
  const map=new Map<string,string>();
  return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}};
};
const install=()=>Object.defineProperty(globalThis,'indexedDB',{value:new IDBFactory(),configurable:true});
async function corruptCurrent(){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('webblend-studio',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put({version:999},'current');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
  db.close();
}
test('IndexedDB loads old localStorage, persists versioned project, and prefers the latest record',async()=>{
  install();const store=local();const scene=starter();const old={version:1,name:'Legacy scene',objects:scene.objects};store.setItem(STORAGE_KEY,JSON.stringify(old));
  const a=await openProjectStore(store);assert.equal(a.mode,'indexeddb');assert.equal(a.load.project.version,2);assert.equal(a.load.project.name,'Legacy scene');
  await a.write({...scene,name:'New saved scene'});const b=await openProjectStore(store);assert.equal(b.load.project.name,'New saved scene');assert.equal(b.load.recovered,true);
  assert.equal(JSON.parse(store.getItem(STORAGE_KEY)!).name,'Legacy scene');
});
test('IndexedDB keeps the previous snapshot and recovers it after corruption',async()=>{
  install();const store=local();const a=await openProjectStore(store);
  await a.write({...starter(),name:'Previous scene'});await a.write({...starter(),name:'Latest scene'});await corruptCurrent();
  const b=await openProjectStore(store);assert.equal(b.load.project.name,'Previous scene');assert.match(b.load.warning??'',/Recovered previous/);
  await b.write({...starter(),name:'Recovered and edited'});const c=await openProjectStore(store);assert.equal(c.load.project.name,'Recovered and edited');
});
test('unavailable IndexedDB falls back to local storage without hiding the warning',async()=>{
  Object.defineProperty(globalThis,'indexedDB',{value:undefined,configurable:true});
  const store=local();const a=await openProjectStore(store);assert.equal(a.mode,'local');assert.match(a.load.warning??'',/IndexedDB unavailable/);
  await a.write({...starter(),name:'Fallback scene'});assert.equal(JSON.parse(store.getItem(STORAGE_KEY)!).name,'Fallback scene');
});
