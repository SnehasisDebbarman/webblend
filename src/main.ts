import './style.css';
import {createObject, KINDS, MAX_OBJECTS, SceneHistory, restore, save, validateProject, type SceneObject, type Project, type Kind, type Vec3} from './model.ts';
import {Viewport,type Mode} from './viewport.ts';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const button=(id:string)=>$<HTMLButtonElement>(id);
const input=(id:string)=>$<HTMLInputElement>(id);
const icon:Record<Kind,string>={cube:'◇',sphere:'◉',cylinder:'▱',cone:'△',plane:'▰',torus:'◎'};
const storage={getItem:(key:string)=>window.localStorage.getItem(key),setItem:(key:string,value:string)=>window.localStorage.setItem(key,value)};
const restored=restore(storage);
let history=new SceneHistory(restored.project);
let selected:string|null=history.project.objects[0]?.id??null;
let viewport:Viewport|undefined;
let timer:ReturnType<typeof setTimeout>|undefined;
let toastTimer:ReturnType<typeof setTimeout>|undefined;
let pending=false;
let protectSaved=!!restored.warning;
let mode:Mode='translate';
let snap=false;
let grid=true;
let exporting=false;
const showToast=(msg:string)=>{const el=$('toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4500);};
const status=(msg:string)=>$('save-status').textContent=msg;
const current=()=>history.project;
const selectedObject=()=>current().objects.find(o=>o.id===selected);
const fail=(message:string)=>{const el=$('error');el.textContent=message;el.hidden=!message;};
function flush(){
  if(!pending||protectSaved)return;
  try{save(storage,current());pending=false;status('Saved locally');}
  catch{status('Not saved — download project');}
}
function scheduleSave(){pending=true;clearTimeout(timer);status('Saving…');timer=setTimeout(flush,220);}
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function fileName(){return current().name.replace(/[^\p{L}\p{N}._-]+/gu,'-').slice(0,100)||'webblend';}
function afterEdit(){protectSaved=false;render();scheduleSave();}
function commit(next:Project){try{if(history.commit(next))afterEdit();}catch(e){showToast((e as Error).message);render();}}
function patch(p:Partial<Omit<SceneObject,'id'>>){if(!selected)return;try{if(history.update(selected,p))afterEdit();}catch(e){showToast((e as Error).message);render();}}
function select(id:string|null){if(id&&!current().objects.some(o=>o.id===id))id=null;selected=id;render();}
function uiTransform(){
  const fields=$('transform-fields');
  for(const [key,label,step] of [['position','Position (m)','0.1'],['rotation','Rotation (°)','5'],['scale','Scale','0.1']] as const){
    const name=document.createElement('span');name.className='field-label';name.textContent=label;fields.append(name);
    const row=document.createElement('div');row.className='vector';
    ['X','Y','Z'].forEach((axis,i)=>{const l=document.createElement('label');l.className=axis.toLowerCase();l.textContent=axis;const n=document.createElement('input');n.type='number';n.step="any";n.id=key+i;n.setAttribute('aria-label',key+' '+axis);if(key==='scale'){n.min='.001';n.max='1000';}else{n.min=key==='position'?'-10000':'-36000';n.max=key==='position'?'10000':'36000';}
    n.addEventListener('change',()=>{const o=selectedObject();if(!o)return;const value=n.valueAsNumber;if(!Number.isFinite(value)||!n.checkValidity()){showToast('Enter a number within the allowed range.');render();return;}const v=[...o[key]] as Vec3;v[i]=value;patch({[key]:v});});l.append(n);row.append(l);});fields.append(row);
  }
}
function render(){
  const p=current();
  if(selected&&!p.objects.some(o=>o.id===selected))selected=null;
  const o=p.objects.find(o=>o.id===selected);
  if(document.activeElement!==input('project-name'))input('project-name').value=p.name;
  $('object-count').textContent=String(p.objects.length);
  const list=$('objects');list.replaceChildren();
  const fragment=document.createDocumentFragment();
  for(const obj of p.objects){
    const b=document.createElement('button');b.className='object'+(obj.id===selected?' selected':'');b.setAttribute('aria-pressed',String(obj.id===selected));b.title=obj.name+(obj.visible?'':' (hidden)');
    const sym=document.createElement('span');sym.className='kind-icon';sym.textContent=icon[obj.kind];const name=document.createElement('span');name.textContent=obj.name+(obj.visible?'':' (hidden)');const dot=document.createElement('span');dot.className='dot';dot.style.background=obj.color;b.append(sym,name,dot);b.onclick=()=>select(obj.id);fragment.append(b);
  }
  list.append(fragment);
  $('properties').hidden=!o;$('empty-inspector').hidden=!!o;
  if(o){
    $('selected-icon').textContent=icon[o.kind];$('selected-kind').textContent=o.kind.toUpperCase()+' MESH';input('obj-name').value=o.name;
    for(const key of ['position','rotation','scale'] as const)o[key].forEach((v,i)=>input(key+i).value=String(Number(v.toFixed(3))));
    input('color').value=o.color;input('roughness').value=String(o.roughness);input('metalness').value=String(o.metalness);$('roughness-value').textContent=o.roughness.toFixed(2);$('metalness-value').textContent=o.metalness.toFixed(2);input('visible').checked=o.visible;
  }
  button('undo').disabled=!history.canUndo;button('redo').disabled=!history.canRedo;button('delete').disabled=!o;button('duplicate').disabled=!o||p.objects.length>=MAX_OBJECTS;
  $('selection').textContent=o?o.name+' selected':'No selection';button('export').disabled=!viewport||exporting;
  viewport?.sync(p);viewport?.select(selected);
}
function add(kind:Kind){const p=current();if(p.objects.length>=MAX_OBJECTS){showToast('Scene object limit reached.');return;}const o=createObject(kind);const count=p.objects.filter(x=>x.kind===kind).length;if(count)o.name+=' '+(count+1);o.position[0]=(p.objects.length%6)*.3;o.position[2]=1.4;p.objects.push(o);selected=o.id;commit(p);}
function duplicate(){const o=selectedObject();if(!o)return;const p=current();if(p.objects.length>=MAX_OBJECTS)return;const dup={...o,id:crypto.randomUUID(),name:(o.name+' copy').slice(0,80),position:[o.position[0]+.5,o.position[1],o.position[2]+.5] as Vec3};p.objects.push(dup);selected=dup.id;commit(p);}
function remove(){if(!selected)return;const p=current();p.objects=p.objects.filter(o=>o.id!==selected);selected=null;commit(p);}
function setMode(next:Mode){mode=next;viewport?.mode(mode);document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));});}
function undo(){if(history.undo())afterEdit();}
function redo(){if(history.redo())afterEdit();}
uiTransform();
for(const k of KINDS){const b=document.createElement('button');b.className='primitive';const glyph=document.createElement('span');glyph.textContent=icon[k];const label=document.createTextNode(k[0].toUpperCase()+k.slice(1));b.append(glyph,label);b.setAttribute('aria-label','Add '+k);b.onclick=()=>add(k);$('primitives').append(b);}
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode as Mode));
try{viewport=new Viewport($('viewport'),{onSelect:select,onTransform:(id,p)=>{try{if(history.update(id,p))afterEdit();else render();}catch(e){showToast((e as Error).message);render();}},onError:fail,onStats:msg=>$('stats').textContent=msg});}
catch{fail('WebGL 2 is unavailable. Enable hardware acceleration or use a supported browser. You can still edit and save project data.');$('stats').textContent='Renderer unavailable';}
button('undo').onclick=undo;button('redo').onclick=redo;button('delete').onclick=remove;button('duplicate').onclick=duplicate;
button('frame').onclick=()=>viewport?.frame(selected);
button('snap').onclick=()=>{snap=!snap;button('snap').setAttribute('aria-pressed',String(snap));viewport?.snap(snap);};
button('grid').onclick=()=>{grid=!grid;button('grid').setAttribute('aria-pressed',String(grid));viewport?.showGrid(grid);};
input('project-name').addEventListener('change',()=>{const p=current();p.name=input('project-name').value.trim()||'Untitled scene';commit(p);input('project-name').value=current().name;});
input('obj-name').addEventListener('change',()=>patch({name:input('obj-name').value.trim()||'Object'}));
input('color').addEventListener('change',()=>patch({color:input('color').value}));
for(const key of ['roughness','metalness'] as const){input(key).addEventListener('input',()=>$(key+'-value').textContent=Number(input(key).value).toFixed(2));input(key).addEventListener('change',()=>patch({[key]:input(key).valueAsNumber}));}
input('visible').addEventListener('change',()=>patch({visible:input('visible').checked}));
button('save').onclick=()=>{download(new Blob([JSON.stringify(current(),null,2)],{type:'application/json'}),fileName()+'.webblend.json');showToast('Project file downloaded.');};
button('new').onclick=()=>{if(!confirm('Create a blank scene? Download your current scene first if needed. You can undo this action.'))return;selected=null;commit({version:1,name:'Untitled scene',objects:[]});viewport?.frame(null);};
button('open').onclick=()=>input('file').click();
input('file').addEventListener('change',async()=>{const file=input('file').files?.[0];input('file').value='';if(!file)return;try{if(file.size>5*1024*1024)throw Error('Project file exceeds 5 MB.');const p=validateProject(JSON.parse(await file.text()));selected=p.objects[0]?.id??null;commit(p);viewport?.frame(null);showToast('Project opened.');}catch(e){showToast('Could not open project: '+(e as Error).message);}});
button('export').onclick=async()=>{if(!viewport||exporting)return;if(!current().objects.some(o=>o.visible)){showToast('Add a visible object before exporting.');return;}exporting=true;button('export').disabled=true;button('export').textContent='Exporting…';try{const data=await viewport.exportGLB();download(new Blob([data],{type:'model/gltf-binary'}),fileName()+'.glb');showToast('GLB exported.');}catch(e){showToast('Export failed: '+(e as Error).message);}finally{exporting=false;button('export').textContent='Export GLB';button('export').disabled=!viewport;}};
window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush();});
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement||e.repeat)return;const key=e.key.toLowerCase();if(e.ctrlKey||e.metaKey){if(key==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(key==='y'){e.preventDefault();redo();}else if(key==='s'){e.preventDefault();button('save').click();}return;}switch(key){case'g':setMode('translate');break;case'r':setMode('rotate');break;case's':setMode('scale');break;case'f':viewport?.frame(selected);break;case'delete':remove();break;case'escape':select(null);break;default:return;}e.preventDefault();});
setMode('translate');render();status(restored.recovered?'Recovered locally':'Ready');if(restored.warning){status('Recovery warning');showToast(restored.warning);}
