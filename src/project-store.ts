import {restore,save,validateProject,type LoadResult,type Project} from './model.ts';
type StorageAdapter=Pick<Storage,'getItem'|'setItem'>;
type ProjectStore={load:LoadResult;mode:'indexeddb'|'local';write:(p:Project)=>Promise<void>};
const DB_NAME='webblend-studio';
const STORE='projects';
function openDatabase():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    let timedOut=false;
    const request=indexedDB.open(DB_NAME,1);
    const timeout=setTimeout(()=>{timedOut=true;reject(Error('Storage opening timed out.'));},1800);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
    request.onsuccess=()=>{clearTimeout(timeout);if(timedOut){request.result.close();return;}resolve(request.result);};
    request.onerror=()=>{clearTimeout(timeout);reject(request.error??Error('Storage unavailable.'));};
    request.onblocked=()=>{clearTimeout(timeout);timedOut=true;reject(Error('Storage is blocked by another tab.'));};
  });
}
function read(db:IDBDatabase,key:string):Promise<unknown>{
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readonly');const req=tx.objectStore(STORE).get(key);
    const timeout=setTimeout(()=>{try{tx.abort();}catch{/* Transaction may have completed. */}reject(Error('Storage read timed out.'));},1800);
    req.onsuccess=()=>{clearTimeout(timeout);resolve(req.result);};req.onerror=()=>{clearTimeout(timeout);reject(req.error);};tx.onabort=()=>{clearTimeout(timeout);reject(tx.error);};
  });
}
function write(db:IDBDatabase,p:Project,keepBackup:boolean):Promise<void>{
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite');const store=tx.objectStore(STORE);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??Error('Save failed.'));tx.onabort=()=>reject(tx.error??Error('Save aborted.'));
    if(keepBackup){const previous=store.get('current');previous.onsuccess=()=>{if(previous.result!==undefined)store.put(previous.result,'backup');store.put(p,'current');};}
    else store.put(p,'current');
  });
}
export async function openProjectStore(local:StorageAdapter):Promise<ProjectStore>{
  const previous=restore(local);
  try{
    const db=await openDatabase();db.onversionchange=()=>db.close();
    let load=previous,keepBackup=true;
    try{const value=await read(db,'current');if(value!==undefined)load={project:validateProject(value),recovered:true};}
    catch{
      keepBackup=false;
      try{const backup=await read(db,'backup');if(backup===undefined)throw Error('No backup.');load={project:validateProject(backup),recovered:true,warning:'Current saved scene could not be read. Recovered previous snapshot.'};}
      catch{load={...previous,warning:'IndexedDB recovery failed. Stored records were not changed.'};}
    }
    return {load,mode:'indexeddb',write:async p=>{await write(db,p,keepBackup);keepBackup=true;}};
  }catch{
    return {load:{...previous,warning:previous.warning??'IndexedDB unavailable. Using local storage; download backups for larger models.'},mode:'local',write:async p=>save(local,p)};
  }
}
