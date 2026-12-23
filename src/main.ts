import './style.css';
import {blank,createObject,PRIMITIVES,MAX_OBJECTS,MAX_PROJECT_BYTES,SceneHistory,validateProject,type SceneObject,type Project,type Kind,type Primitive,type Vec3} from './model.ts';
import {openProjectStore} from './project-store.ts';
import {Viewport,type Mode,type CameraView} from './viewport.ts';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const button=(id:string)=>$<HTMLButtonElement>(id);
const input=(id:string)=>$<HTMLInputElement>(id);
const icon:Record<Kind,string>={cube:'◇',sphere:'◉',cylinder:'▱',cone:'△',plane:'▰',torus:'◎',capsule:'⬭',icosahedron:'⬡',octahedron:'◈',circle:'○',mesh:'⬢'};
const storage={getItem:(key:string)=>window.localStorage.getItem(key),setItem:(key:string,value:string)=>window.localStorage.setItem(key,value)};
let toastTimer:ReturnType<typeof setTimeout>|undefined;
const showToast=(msg:string)=>{const el=$('toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,5500);};
const status=(msg:string)=>$('save-status').textContent=msg;
const fail=(message:string)=>{const el=$('error');el.textContent=message;el.hidden=!message;};
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}

async function init(){
  $('app').inert=true;status('Restoring workspace…');
  const store=await openProjectStore(storage);
  const restored=store.load;
  let history=new SceneHistory(restored.project);
  let selected:string|null=history.project.objects[0]?.id??null;
  let viewport:Viewport|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let revision=0,lastWritten=0,lastStarted=0;
  let mode:Mode='translate';
  let snap=false,grid=true,wireframe=false,localAxes=false;
  let view:CameraView='perspective';
  let exporting=false,importing=false;
  const current=()=>history.project;
  const selectedObject=()=>current().objects.find(o=>o.id===selected);
  const fileName=()=>current().name.replace(/[^\p{L}\p{N}._-]+/gu,'-').slice(0,100)||'webblend';
  async function flush(){
    if(revision<=lastWritten||revision<=lastStarted)return;
    const saving=revision;lastStarted=saving;
    try{await store.write(current());lastWritten=Math.max(lastWritten,saving);if(revision===saving)status(store.mode==='indexeddb'?'Saved locally':'Saved (local storage)');}
    catch{if(lastStarted===saving)lastStarted=lastWritten;if(revision===saving){status('Not saved — download project');showToast('Local save failed. Download your project file to keep a backup.');}}
  }
  function scheduleSave(){revision++;clearTimeout(timer);status('Saving…');timer=setTimeout(()=>void flush(),220);}
  function afterEdit(){render(true);scheduleSave();}
  function commit(next:Project):boolean{try{if(history.commit(next))afterEdit();return true;}catch(e){showToast((e as Error).message);render(false);return false;}}
  function patch(p:Partial<Omit<SceneObject,'id'>>){if(!selected)return;try{if(history.update(selected,p))afterEdit();}catch(e){showToast((e as Error).message);render(true);}}
  function select(id:string|null){if(id&&!current().objects.some(o=>o.id===id))id=null;selected=id;render(false);}
  function uiTransform(){
    const fields=$('transform-fields');
    for(const [key,label] of [['position','Position (m)'],['rotation','Rotation (°)'],['scale','Scale']] as const){
      const name=document.createElement('span');name.className='field-label';name.textContent=label;fields.append(name);
      const row=document.createElement('div');row.className='vector';
      ['X','Y','Z'].forEach((axis,i)=>{const l=document.createElement('label');l.className=axis.toLowerCase();l.textContent=axis;const n=document.createElement('input');n.type='number';n.step='any';n.id=key+i;n.setAttribute('aria-label',key+' '+axis);
        if(key==='scale'){n.min='.001';n.max='1000';}else{n.min=key==='position'?'-10000':'-36000';n.max=key==='position'?'10000':'36000';}
        n.addEventListener('change',()=>{const o=selectedObject();if(!o)return;const value=n.valueAsNumber;if(!Number.isFinite(value)||!n.checkValidity()){showToast('Enter a number within the allowed range.');render(false);return;}const v=[...o[key]] as Vec3;v[i]=value;patch({[key]:v});});l.append(n);row.append(l);});fields.append(row);
    }
  }
  function renderList(p:Project){
    const query=input('object-search').value.trim().toLowerCase();
    const filtered=p.objects.filter(o=>!query||o.name.toLowerCase().includes(query)||o.kind.includes(query));
    $('object-count').textContent=query?`${filtered.length}/${p.objects.length}`:String(p.objects.length);
    const list=$('objects'),fragment=document.createDocumentFragment();
    for(const obj of filtered){
      const b=document.createElement('button');b.className='object'+(obj.id===selected?' selected':'');b.setAttribute('aria-pressed',String(obj.id===selected));b.title=obj.name+(obj.visible?'':' (hidden)');
      const sym=document.createElement('span');sym.className='kind-icon';sym.textContent=icon[obj.kind];const name=document.createElement('span');name.textContent=obj.name+(obj.visible?'':' (hidden)');const dot=document.createElement('span');dot.className='dot';dot.style.background=obj.color;
      b.append(sym,name,dot);b.onclick=()=>select(obj.id);fragment.append(b);
    }
    if(!filtered.length){const empty=document.createElement('div');empty.className='object-filter-empty';empty.textContent=query?'No matching objects.':'Add a primitive or import a GLB.';fragment.append(empty);}
    list.replaceChildren(fragment);
  }
  function render(sync:boolean){
    const p=current();
    if(selected&&!p.objects.some(o=>o.id===selected))selected=null;
    const o=p.objects.find(o=>o.id===selected);
    if(sync)viewport?.sync(p);
    viewport?.select(selected);
    if(document.activeElement!==input('project-name'))input('project-name').value=p.name;
    renderList(p);
    $('properties').hidden=!o;$('empty-inspector').hidden=!!o;
    if(o){
      $('selected-icon').textContent=icon[o.kind];$('selected-kind').textContent=o.kind==='mesh'?'IMPORTED MESH':o.kind.toUpperCase()+' MESH';input('obj-name').value=o.name;
      for(const key of ['position','rotation','scale'] as const)o[key].forEach((v,i)=>input(key+i).value=String(Number(v.toFixed(3))));
      input('color').value=o.color;input('roughness').value=String(o.roughness);input('metalness').value=String(o.metalness);$('roughness-value').textContent=o.roughness.toFixed(2);$('metalness-value').textContent=o.metalness.toFixed(2);input('visible').checked=o.visible;
      const dimensions=$('dimensions');dimensions.replaceChildren();
      const size=viewport?.dimensions(o.id);
      if(size)size.forEach((value,i)=>{const span=document.createElement('span');span.textContent=['X','Y','Z'][i]+' '+Number(value.toFixed(3));span.title=value.toFixed(6)+' m';dimensions.append(span);});
      else dimensions.textContent='—';
    }
    button('undo').disabled=!history.canUndo;button('redo').disabled=!history.canRedo;button('delete').disabled=!o;button('duplicate').disabled=!o||p.objects.length>=MAX_OBJECTS;
    button('isolate').disabled=!o;button('show-all').disabled=p.objects.every(o=>o.visible);
    $('selection').textContent=o?o.name+' selected':'No selection';button('export').disabled=!viewport||exporting;
  }
  function add(kind:Primitive){
    const p=current();if(p.objects.length>=MAX_OBJECTS){showToast('Scene object limit reached.');return;}
    const o=createObject(kind);const count=p.objects.filter(x=>x.kind===kind).length;if(count)o.name+=' '+(count+1);o.position[0]=(p.objects.length%6)*.3;o.position[2]=1.4;p.objects.push(o);
    const previous=selected;selected=o.id;if(!commit(p)){selected=previous;render(false);}
  }
  function duplicate(){
    const o=selectedObject();if(!o)return;const p=current();if(p.objects.length>=MAX_OBJECTS)return;
    const dup={...o,id:crypto.randomUUID(),name:(o.name+' copy').slice(0,80),position:[Math.min(o.position[0]+.5,10000),o.position[1],Math.min(o.position[2]+.5,10000)] as Vec3};p.objects.push(dup);const previous=selected;selected=dup.id;
    if(!commit(p)){selected=previous;render(false);}
  }
  function remove(){if(!selected)return;const p=current();p.objects=p.objects.filter(o=>o.id!==selected);selected=null;commit(p);}
  function isolate(){if(!selected)return;const p=current();p.objects=p.objects.map(o=>({...o,visible:o.id===selected}));commit(p);}
  function showAll(){const p=current();p.objects=p.objects.map(o=>({...o,visible:true}));commit(p);}
  function setMode(next:Mode){mode=next;viewport?.mode(mode);document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));});}
  function setView(next:CameraView){
    if(viewport&&!viewport.setView(next,null)){($<HTMLSelectElement>('view-select')).value=view;return;}
    view=next;$<HTMLSelectElement>('view-select').value=view;
    $('view-label').textContent=view[0].toUpperCase()+view.slice(1)+(view==='perspective'?'':' · Orthographic');
    $('viewport').querySelector('.view-hints')!.textContent=view==='perspective'?'Drag to orbit · Scroll to zoom · Right drag to pan':'Scroll to zoom · Right drag to pan';
  }
  function undo(){if(history.undo())afterEdit();}
  function redo(){if(history.redo())afterEdit();}
  uiTransform();
  for(const k of PRIMITIVES){const b=document.createElement('button');b.className='primitive';const glyph=document.createElement('span');glyph.textContent=icon[k];b.append(glyph,document.createTextNode(k[0].toUpperCase()+k.slice(1)));b.setAttribute('aria-label','Add '+k);b.onclick=()=>add(k);$('primitives').append(b);}
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode as Mode));
  try{viewport=new Viewport($('viewport'),{onSelect:select,onTransform:(id,p)=>{try{if(history.update(id,p))afterEdit();else render(true);}catch(e){showToast((e as Error).message);render(true);}},onError:fail,onStats:msg=>$('stats').textContent=msg});}
  catch{fail('WebGL 2 is unavailable. Enable hardware acceleration or use a supported browser. You can still edit and save project data.');$('stats').textContent='Renderer unavailable';}
  button('undo').onclick=undo;button('redo').onclick=redo;button('delete').onclick=remove;button('duplicate').onclick=duplicate;
  button('isolate').onclick=isolate;button('show-all').onclick=showAll;input('object-search').addEventListener('input',()=>renderList(current()));
  button('frame').onclick=()=>viewport?.frame(selected);button('frame-all').onclick=()=>viewport?.frame(null);
  button('snap').onclick=()=>{snap=!snap;button('snap').setAttribute('aria-pressed',String(snap));viewport?.snap(snap);};
  button('grid').onclick=()=>{grid=!grid;button('grid').setAttribute('aria-pressed',String(grid));viewport?.showGrid(grid);};
  button('space').onclick=()=>{localAxes=!localAxes;button('space').setAttribute('aria-pressed',String(localAxes));button('space').textContent=localAxes?'Local':'World';viewport?.setSpace(localAxes);};
  button('wireframe').onclick=()=>{wireframe=!wireframe;button('wireframe').setAttribute('aria-pressed',String(wireframe));$('shade-label').textContent=wireframe?'Wireframe':'Solid';viewport?.setWireframe(wireframe);};
  $('view-select').addEventListener('change',()=>setView($<HTMLSelectElement>('view-select').value as CameraView));
  button('reset-transform').onclick=()=>patch({position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]});
  input('project-name').addEventListener('change',()=>{const p=current();p.name=input('project-name').value.trim()||'Untitled scene';commit(p);input('project-name').value=current().name;});
  input('obj-name').addEventListener('change',()=>patch({name:input('obj-name').value.trim()||'Object'}));
  input('color').addEventListener('change',()=>patch({color:input('color').value}));
  for(const key of ['roughness','metalness'] as const){input(key).addEventListener('input',()=>$(key+'-value').textContent=Number(input(key).value).toFixed(2));input(key).addEventListener('change',()=>patch({[key]:input(key).valueAsNumber}));}
  input('visible').addEventListener('change',()=>patch({visible:input('visible').checked}));
  button('save').onclick=()=>{download(new Blob([JSON.stringify(current())],{type:'application/json'}),fileName()+'.webblend.json');showToast('Project download started.');};
  button('new').onclick=()=>{if(!confirm('Create a blank scene? Download your current scene first if needed. You can undo this action while it remains in history.'))return;selected=null;commit(blank());viewport?.frame(null);};
  button('open').onclick=()=>input('file').click();
  input('file').addEventListener('change',async()=>{
    const file=input('file').files?.[0];input('file').value='';if(!file)return;
    const started=revision;
    try{
      if(file.size>MAX_PROJECT_BYTES)throw Error('Project file exceeds 16 MiB.');
      const p=validateProject(JSON.parse(await file.text()));
      if(revision!==started&&!confirm('The scene changed while this file was loading. Replace the current scene?'))return;
      selected=p.objects[0]?.id??null;if(commit(p)){render(false);viewport?.frame(null);showToast('Project opened.');}
    }catch(e){showToast('Could not open project: '+(e as Error).message);}
  });
  button('import-glb').onclick=()=>input('glb-file').click();
  input('glb-file').addEventListener('change',async()=>{
    const file=input('glb-file').files?.[0];input('glb-file').value='';if(!file||importing)return;
    importing=true;button('import-glb').disabled=true;button('import-glb').textContent='Importing…';
    try{
      const {importGLB,MAX_GLB_BYTES}=await import('./glb.ts');
      if(file.size>MAX_GLB_BYTES)throw Error('GLB exceeds 8 MiB.');
      const imported=await importGLB(await file.arrayBuffer());
      const p=current();p.objects.push(...imported.objects);Object.assign(p.assets,imported.assets);
      const valid=validateProject(p);
      selected=imported.objects[0].id;
      if(commit(valid)){render(false);viewport?.frame(null);showToast(`${imported.objects.length} mesh object(s) imported.`);}
    }catch(e){showToast('Import failed: '+(e as Error).message);}
    finally{importing=false;button('import-glb').disabled=false;button('import-glb').textContent='Import GLB';}
  });
  button('export').onclick=async()=>{
    if(!viewport||exporting)return;if(!current().objects.some(o=>o.visible)){showToast('Add a visible object before exporting.');return;}
    exporting=true;button('export').disabled=true;button('export').textContent='Exporting…';const name=fileName();
    try{const data=await viewport.exportGLB();download(new Blob([data],{type:'model/gltf-binary'}),name+'.glb');showToast('GLB export download started.');}
    catch(e){showToast('Export failed: '+(e as Error).message);}
    finally{exporting=false;button('export').textContent='Export GLB';button('export').disabled=!viewport;}
  };
  window.addEventListener('pagehide',()=>void flush());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void flush();});
  window.addEventListener('keydown',e=>{
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement||e.repeat)return;
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){if(key==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(key==='y'){e.preventDefault();redo();}else if(key==='s'){e.preventDefault();button('save').click();}return;}
    switch(key){case'g':setMode('translate');break;case'r':setMode('rotate');break;case's':setMode('scale');break;case'f':viewport?.frame(selected);break;case'h':{const o=selectedObject();if(o)patch({visible:!o.visible});break;}case'delete':remove();break;case'escape':select(null);break;case'1':setView('front');break;case'2':setView('right');break;case'3':setView('top');break;case'4':setView('perspective');break;default:return;}e.preventDefault();
  });
  setMode('translate');render(true);viewport?.frame(null);$('app').inert=false;
  status(restored.recovered?'Recovered locally':'Ready');if(restored.warning){status('Recovery warning');showToast(restored.warning);}
}
void init().catch(error=>{$('app').inert=false;status('Startup failed');fail('Unable to initialize WebBlend: '+(error as Error).message);});
