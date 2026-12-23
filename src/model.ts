export const KINDS = ['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus'] as const;
export type Kind = typeof KINDS[number];
export type Vec3 = [number, number, number];
export type SceneObject = {id: string; name: string; kind: Kind; position: Vec3; rotation: Vec3; scale: Vec3; color: string; roughness: number; metalness: number; visible: boolean};
export type Project = {version: 1; name: string; objects: SceneObject[]};
export const MAX_OBJECTS = 1000;
export const HISTORY_LIMIT = 40;
export const STORAGE_KEY = 'webblend.project.v1';
const copy = <T>(value:T):T => structuredClone(value);
const numberIn = (v:unknown, min:number, max:number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const vecIn = (v:unknown, min:number, max:number): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(n => numberIn(n,min,max));
const stringIn = (v:unknown,max:number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
export function validateProject(input: unknown): Project {
  if (!input || typeof input !== 'object') throw Error('Invalid project.');
  const p = input as Project;
  if (p.version !== 1 || !stringIn(p.name, 120) || !Array.isArray(p.objects) || p.objects.length > MAX_OBJECTS) throw Error('Unsupported or oversized project.');
  const ids = new Set<string>();
  const objects = p.objects.map(o => {
    if (!o || !stringIn(o.id, 80) || ids.has(o.id) || !stringIn(o.name, 80) || !KINDS.includes(o.kind) ||
      !vecIn(o.position,-10000,10000) || !vecIn(o.rotation,-36000,36000) || !vecIn(o.scale,0.001,1000) ||
      typeof o.color !== 'string' || !/^#[a-f\d]{6}$/i.test(o.color) || !numberIn(o.roughness,0,1) ||
      !numberIn(o.metalness,0,1) || typeof o.visible !== 'boolean') throw Error('Invalid object in project.');
    ids.add(o.id);
    return {id:o.id,name:o.name,kind:o.kind,position:copy(o.position),rotation:copy(o.rotation),scale:copy(o.scale),color:o.color,roughness:o.roughness,metalness:o.metalness,visible:o.visible};
  });
  return {version:1,name:p.name,objects};
}
export function createObject(kind:Kind, id:string = crypto.randomUUID()):SceneObject {
  return {id, name:kind[0].toUpperCase()+kind.slice(1), kind, position:[0,kind==='plane'?0:0.5,0], rotation:[0,0,0], scale:[1,1,1],color:'#94b4b7',roughness:0.55,metalness:0.1,visible:true};
}
export function starter(): Project {
  const cube = createObject('cube','starter-cube'); cube.position=[-1.25,.7,0]; cube.scale=[1.4,1.4,1.4];cube.color='#b5bfc6';cube.name='Block';
  const sphere = createObject('sphere','starter-sphere');sphere.position=[.3,.6,0];sphere.scale=[1.2,1.2,1.2];sphere.color='#78acaa';sphere.name='Sphere';
  const cylinder = createObject('cylinder','starter-cylinder');cylinder.position=[1.6,.8,0];cylinder.scale=[1,1.6,1];cylinder.color='#e0b27e';cylinder.name='Column';
  return {version:1,name:'Untitled scene',objects:[cube,sphere,cylinder]};
}
export class SceneHistory {
  private past:Project[]=[];
  private future:Project[]=[];
  private current:Project;
  private limit:number;
  constructor(project:Project, limit=HISTORY_LIMIT) {this.current=validateProject(project);this.limit=limit;}
  get project():Project{return copy(this.current);}
  get canUndo(){return this.past.length>0;}
  get canRedo(){return this.future.length>0;}
  commit(next:Project):boolean{
    const valid=validateProject(next);
    if(JSON.stringify(valid)===JSON.stringify(this.current))return false;
    this.past.push(this.current);
    if(this.past.length>this.limit)this.past.shift();
    this.current=valid;this.future=[];return true;
  }
  update(id:string,patch:Partial<Omit<SceneObject,'id'>>):boolean {
    const next=this.project; const i=next.objects.findIndex(o=>o.id===id);
    if(i<0)return false;
    next.objects[i]={...next.objects[i],...patch};return this.commit(next);
  }
  undo():boolean{const next=this.past.pop();if(!next)return false;this.future.push(this.current);this.current=next;return true;}
  redo():boolean{const next=this.future.pop();if(!next)return false;this.past.push(this.current);this.current=next;return true;}
}
export type LoadResult={project:Project; warning?:string; recovered:boolean};
export function restore(storage:Pick<Storage,'getItem'>):LoadResult{
  try{const raw=storage.getItem(STORAGE_KEY);return raw ? {project:validateProject(JSON.parse(raw)),recovered:true} : {project:starter(),recovered:false};}
  catch{return {project:starter(),recovered:false,warning:'Saved scene could not be read. Its stored copy has not been replaced.'};}
}
export function save(storage:Pick<Storage,'setItem'>, project:Project){storage.setItem(STORAGE_KEY,JSON.stringify(validateProject(project)));}
