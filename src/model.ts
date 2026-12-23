export const PRIMITIVES = ['cube','sphere','cylinder','cone','plane','torus','capsule','icosahedron','octahedron','circle'] as const;
export type Primitive = typeof PRIMITIVES[number];
export const KINDS = [...PRIMITIVES,'mesh'] as const;
export type Kind = typeof KINDS[number];
export type Vec3 = [number,number,number];
export type MeshAsset = Readonly<{vertexCount:number; indexCount:number; position:string; normal:string; index:string}>;
export type SceneObject = {id:string;name:string;kind:Kind;position:Vec3;rotation:Vec3;scale:Vec3;color:string;roughness:number;metalness:number;visible:boolean;assetId?:string};
export type Project = {version:2;name:string;objects:SceneObject[];assets:Record<string,MeshAsset>};
export const MAX_OBJECTS=1000;
export const MAX_VERTICES=180000;
export const MAX_INDICES=540000;
export const MAX_PROJECT_BYTES=16*1024*1024;
export const HISTORY_LIMIT=40;
export const STORAGE_KEY='webblend.project.v1'; // Stable key so previous local saves migrate.
const MAX_ASSET_HISTORY=18*1024*1024;
const copy=<T>(value:T):T=>structuredClone(value);
const numberIn=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const vecIn=(v:unknown,min:number,max:number):v is Vec3=>Array.isArray(v)&&v.length===3&&v.every(n=>numberIn(n,min,max));
const stringIn=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const assetKey=(v:unknown):v is string=>typeof v==='string'&&/^[a-z0-9-]{1,80}$/i.test(v)&&v!=='constructor'&&v!=='prototype';
const checkedAssets=new WeakSet<MeshAsset>();
export function encodeBytes(view:ArrayBufferView):string{
  const bytes=new Uint8Array(view.buffer,view.byteOffset,view.byteLength);
  let result='';
  const chunk=0x8000;
  for(let i=0;i<bytes.length;i+=chunk)result+=String.fromCharCode(...bytes.subarray(i,i+chunk));
  return btoa(result);
}
export function decodeBytes(data:string, expected:number):ArrayBuffer{
  if(typeof data!=='string'||data.length!==4*Math.ceil(expected/3))throw Error('Invalid mesh data length.');
  const raw=atob(data);
  if(raw.length!==expected)throw Error('Invalid mesh data.');
  const bytes=new Uint8Array(expected);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes.buffer;
}
function validateAsset(input:unknown):MeshAsset{
  if(!input||typeof input!=='object')throw Error('Invalid mesh asset.');
  const a=input as MeshAsset;
  if(checkedAssets.has(a))return a;
  if(!Number.isInteger(a.vertexCount)||a.vertexCount<3||a.vertexCount>MAX_VERTICES||!Number.isInteger(a.indexCount)||a.indexCount<3||a.indexCount>MAX_INDICES||a.indexCount%3)throw Error('Invalid mesh size.');
  const pos=new Float32Array(decodeBytes(a.position,a.vertexCount*12));
  const normals=new Float32Array(decodeBytes(a.normal,a.vertexCount*12));
  const indices=new Uint32Array(decodeBytes(a.index,a.indexCount*4));
  if(!pos.every(v=>numberIn(v,-20000,20000))||!normals.every(v=>numberIn(v,-1.001,1.001))||!indices.every(v=>v<a.vertexCount))throw Error('Invalid or out-of-range mesh geometry.');
  const valid=Object.freeze({vertexCount:a.vertexCount,indexCount:a.indexCount,position:a.position,normal:a.normal,index:a.index});
  checkedAssets.add(valid);return valid;
}
export function createMeshAsset(position:Float32Array,normal:Float32Array,index:Uint32Array):MeshAsset{
  if(position.length%3||normal.length!==position.length)throw Error('Invalid vertex attributes.');
  if(position.length/3>MAX_VERTICES||index.length>MAX_INDICES)throw Error('Mesh exceeds geometry limits.');
  return validateAsset({vertexCount:position.length/3,indexCount:index.length,position:encodeBytes(position),normal:encodeBytes(normal),index:encodeBytes(index)});
}
export function validateProject(input:unknown):Project{
  if(!input||typeof input!=='object')throw Error('Invalid project.');
  const raw=input as Omit<Project,'version'>&{version:number};
  if(![1,2].includes(raw.version)||!stringIn(raw.name,120)||!Array.isArray(raw.objects)||raw.objects.length>MAX_OBJECTS)throw Error('Unsupported or oversized project.');
  const rawAssets=raw.version===1?{}:raw.assets;
  if(!rawAssets||typeof rawAssets!=='object'||Array.isArray(rawAssets)||Object.keys(rawAssets).length>MAX_OBJECTS)throw Error('Invalid asset catalog.');
  const assets:Record<string,MeshAsset>={};
  const ids=new Set<string>();
  let vertices=0,indices=0;
  const objects=raw.objects.map(o=>{
    if(!o||!stringIn(o.id,80)||ids.has(o.id)||!stringIn(o.name,80)||!KINDS.includes(o.kind)||
      !vecIn(o.position,-10000,10000)||!vecIn(o.rotation,-36000,36000)||!vecIn(o.scale,.001,1000)||
      typeof o.color!=='string'||!/^#[a-f\d]{6}$/i.test(o.color)||!numberIn(o.roughness,0,1)||!numberIn(o.metalness,0,1)||typeof o.visible!=='boolean') throw Error('Invalid object in project.');
    ids.add(o.id);
    const base:SceneObject={id:o.id,name:o.name,kind:o.kind,position:copy(o.position),rotation:copy(o.rotation),scale:copy(o.scale),color:o.color,roughness:o.roughness,metalness:o.metalness,visible:o.visible};
    if(o.kind==='mesh'){
      if(!assetKey(o.assetId)||!Object.hasOwn(rawAssets,o.assetId))throw Error('Missing mesh asset.');
      const asset=assets[o.assetId]??validateAsset(rawAssets[o.assetId]);
      assets[o.assetId]=asset;base.assetId=o.assetId;
      vertices+=asset.vertexCount;indices+=asset.indexCount;
      if(vertices>MAX_VERTICES||indices>MAX_INDICES)throw Error('Project mesh geometry limit reached.');
    }
    return base;
  });
  return {version:2,name:raw.name,objects,assets};
}
export function createObject(kind:Kind,id:string=crypto.randomUUID()):SceneObject{
  return {id,name:kind[0].toUpperCase()+kind.slice(1),kind,position:[0,kind==='plane'||kind==='circle'?0:.5,0],rotation:[0,0,0],scale:[1,1,1],color:'#94b4b7',roughness:.55,metalness:.1,visible:true};
}
export function blank():Project{return {version:2,name:'Untitled scene',objects:[],assets:{}};}
export function starter():Project{
  const cube=createObject('cube','starter-cube');cube.position=[-1.25,.7,0];cube.scale=[1.4,1.4,1.4];cube.color='#b5bfc6';cube.name='Block';
  const sphere=createObject('sphere','starter-sphere');sphere.position=[.3,.6,0];sphere.scale=[1.2,1.2,1.2];sphere.color='#78acaa';sphere.name='Sphere';
  const cylinder=createObject('cylinder','starter-cylinder');cylinder.position=[1.6,.8,0];cylinder.scale=[1,1.6,1];cylinder.color='#e0b27e';cylinder.name='Column';
  return {...blank(),objects:[cube,sphere,cylinder]};
}
const snapshot=(p:Project):Project=>({version:2,name:p.name,objects:copy(p.objects),assets:{...p.assets}});
function same(a:Project,b:Project){
  if(a.name!==b.name||JSON.stringify(a.objects)!==JSON.stringify(b.objects))return false;
  const keys=Object.keys(a.assets);
  return keys.length===Object.keys(b.assets).length&&keys.every(k=>{const x=a.assets[k],y=b.assets[k];return !!y&&(x===y||(x.position===y.position&&x.normal===y.normal&&x.index===y.index));});
}
export class SceneHistory{
  private past:Project[]=[];
  private future:Project[]=[];
  private current:Project;
  private limit:number;
  constructor(project:Project,limit=HISTORY_LIMIT){this.current=validateProject(project);this.limit=limit;}
  get project():Project{return snapshot(this.current);}
  get canUndo(){return this.past.length>0;}
  get canRedo(){return this.future.length>0;}
  private prune(){
    if(this.past.length>this.limit)this.past.shift();
    const assetBytes=()=>{const assets=new Set<MeshAsset>();for(const p of [...this.past,this.current])for(const a of Object.values(p.assets))assets.add(a);return [...assets].reduce((n,a)=>n+a.position.length+a.normal.length+a.index.length,0);};
    while(this.past.length&&assetBytes()>MAX_ASSET_HISTORY)this.past.shift();
  }
  commit(next:Project):boolean{
    const valid=validateProject(next);
    if(same(valid,this.current))return false;
    this.past.push(this.current);this.current=valid;this.future=[];this.prune();return true;
  }
  update(id:string,patch:Partial<Omit<SceneObject,'id'>>):boolean{
    const next=this.project;const i=next.objects.findIndex(o=>o.id===id);if(i<0)return false;
    next.objects[i]={...next.objects[i],...patch};return this.commit(next);
  }
  undo():boolean{const next=this.past.pop();if(!next)return false;this.future.push(this.current);this.current=next;return true;}
  redo():boolean{const next=this.future.pop();if(!next)return false;this.past.push(this.current);this.current=next;this.prune();return true;}
}
export type LoadResult={project:Project;warning?:string;recovered:boolean};
export function restore(storage:Pick<Storage,'getItem'>):LoadResult{
  try{const raw=storage.getItem(STORAGE_KEY);return raw?{project:validateProject(JSON.parse(raw)),recovered:true}:{project:starter(),recovered:false};}
  catch{return {project:starter(),recovered:false,warning:'Saved scene could not be read. Download backups before replacing it.'};}
}
export function save(storage:Pick<Storage,'setItem'>,project:Project){storage.setItem(STORAGE_KEY,JSON.stringify(validateProject(project)));}
