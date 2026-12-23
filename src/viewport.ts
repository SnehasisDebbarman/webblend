import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import type {Kind, Project, SceneObject, Vec3} from './model.ts';

export type Mode = 'translate'|'rotate'|'scale';
type Options={onSelect:(id:string|null)=>void;onTransform:(id:string,patch:Pick<SceneObject,'position'|'rotation'|'scale'>)=>void;onStats:(text:string)=>void;onError:(message:string)=>void};
const deg=(v:number)=>THREE.MathUtils.radToDeg(v);
const rad=(v:number)=>THREE.MathUtils.degToRad(v);
const limit=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const geometryFactories:Record<Kind,()=>THREE.BufferGeometry>={
  cube:()=>new THREE.BoxGeometry(1,1,1),
  sphere:()=>new THREE.SphereGeometry(.5,32,20),
  cylinder:()=>new THREE.CylinderGeometry(.5,.5,1,32),
  cone:()=>new THREE.ConeGeometry(.5,1,32),
  plane:()=>{const g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);return g;},
  torus:()=>new THREE.TorusGeometry(.38,.12,12,40)
};
export class Viewport {
  private renderer:THREE.WebGLRenderer;
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(43,1,.05,4000);
  private orbit:OrbitControls;
  private gizmo:TransformControls;
  private meshes=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>>();
  private geometries=new Map<Kind,THREE.BufferGeometry>();
  private parent=new THREE.Group();
  private grid=new THREE.GridHelper(40,40,0x637d80,0x35474c);
  private axes=new THREE.AxesHelper(2);
  private selected:string|null=null;
  private frameId=0;
  private lost=false;
  private dragging=false;
  private gestureUsedGizmo=false;
  private start:{x:number;y:number}|null=null;
  private observer:ResizeObserver;
  private raycaster=new THREE.Raycaster();
  private pointer=new THREE.Vector2();
  constructor(private host:HTMLElement,private options:Options){
    this.scene.background=new THREE.Color('#202a2e');
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.15;
    this.renderer.domElement.setAttribute('aria-label','3D rendering canvas');
    this.host.prepend(this.renderer.domElement);
    this.camera.position.set(5.6,4.3,7.2);
    this.orbit=new OrbitControls(this.camera,this.renderer.domElement);
    this.orbit.target.set(0,.5,0);
    this.orbit.enableDamping=false;
    this.orbit.minDistance=.2;this.orbit.maxDistance=1500;
    this.orbit.update();
    this.orbit.addEventListener('change',this.invalidate);
    this.gizmo=new TransformControls(this.camera,this.renderer.domElement);
    this.gizmo.setSize(.85);
    this.gizmo.addEventListener('change',this.invalidate);
    this.gizmo.addEventListener('dragging-changed',e=>{
      const old=this.dragging;
      this.dragging=Boolean(e.value);
      this.orbit.enabled=!this.dragging;
      if(this.dragging)this.gestureUsedGizmo=true;
      if(old&&!this.dragging&&this.gizmo.object&&this.selected){
        const o=this.gizmo.object;
        const patch={position:o.position.toArray().map(v=>limit(v,-10000,10000)) as Vec3,rotation:o.rotation.toArray().slice(0,3).map(v=>limit(deg(Number(v)),-36000,36000)) as Vec3,scale:o.scale.toArray().map(v=>limit(v,.001,1000)) as Vec3};
        this.options.onTransform(this.selected,patch);
      }
      this.invalidate();
    });
    this.scene.add(this.gizmo.getHelper(),this.parent,this.grid,this.axes);
    this.scene.add(new THREE.HemisphereLight(0xcde7ef,0x364341,2.1));
    const key=new THREE.DirectionalLight(0xffeed7,3);key.position.set(4,8,6);this.scene.add(key);
    const fill=new THREE.DirectionalLight(0xb6d9ff,1.5);fill.position.set(-5,3,-4);this.scene.add(fill);
    this.renderer.domElement.addEventListener('pointerdown',e=>{if(e.button===0){this.start={x:e.clientX,y:e.clientY};this.gestureUsedGizmo=this.dragging||this.gizmo.axis!==null;}});
    this.renderer.domElement.addEventListener('pointerup',e=>this.pick(e));
    this.renderer.domElement.addEventListener('pointercancel',()=>{this.start=null;});
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;this.options.onError('Graphics context lost. Your scene is still in memory. Waiting for GPU recovery…');});
    this.renderer.domElement.addEventListener('webglcontextrestored',()=>{this.lost=false;this.options.onError('');this.invalidate();});
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(this.host);
    this.resize();
  }
  private resize(){const {clientWidth:w,clientHeight:h}=this.host;if(w<1||h<1)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.invalidate();}
  private invalidate=()=>{if(this.frameId||this.lost)return;this.frameId=requestAnimationFrame(()=>{this.frameId=0;if(this.lost)return;this.renderer.render(this.scene,this.camera);const info=this.renderer.info.render;this.options.onStats(`${info.triangles.toLocaleString()} tris · ${info.calls} draw calls`);});};
  private geometry(kind:Kind){let g=this.geometries.get(kind);if(!g){g=geometryFactories[kind]();this.geometries.set(kind,g);}return g;}
  private pick(e:PointerEvent){const start=this.start;this.start=null;if(e.button!==0||!start||this.dragging||this.gestureUsedGizmo||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return;const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);const meshes=[...this.meshes.values()].filter(m=>m.visible);const hit=this.raycaster.intersectObjects(meshes,false)[0];this.options.onSelect(hit?String(hit.object.userData.id):null);}
  sync(project:Project){
    const ids=new Set(project.objects.map(o=>o.id));
    for(const [id,mesh] of this.meshes)if(!ids.has(id)){if(this.selected===id)this.gizmo.detach();this.parent.remove(mesh);mesh.material.dispose();this.meshes.delete(id);}
    for(const obj of project.objects){
      let mesh=this.meshes.get(obj.id);
      if(!mesh){mesh=new THREE.Mesh(this.geometry(obj.kind),new THREE.MeshStandardMaterial({side:THREE.DoubleSide}));mesh.userData.id=obj.id;this.parent.add(mesh);this.meshes.set(obj.id,mesh);}
      if(mesh.geometry!==this.geometry(obj.kind))mesh.geometry=this.geometry(obj.kind);
      mesh.name=obj.name;mesh.visible=obj.visible;
      mesh.position.fromArray(obj.position);mesh.rotation.set(...obj.rotation.map(rad) as Vec3);mesh.scale.fromArray(obj.scale);
      mesh.material.color.set(obj.color);mesh.material.roughness=obj.roughness;mesh.material.metalness=obj.metalness;
    }
    this.select(this.selected);this.invalidate();
  }
  select(id:string|null){this.selected=id;const selected=id?this.meshes.get(id):undefined;if(selected?.visible){if(this.gizmo.object!==selected)this.gizmo.attach(selected);}else this.gizmo.detach();this.invalidate();}
  mode(mode:Mode){this.gizmo.setMode(mode);this.invalidate();}
  snap(enabled:boolean){this.gizmo.setTranslationSnap(enabled?.25:null);this.gizmo.setRotationSnap(enabled?Math.PI/12:null);this.gizmo.setScaleSnap(enabled?.1:null);this.invalidate();}
  showGrid(enabled:boolean){this.grid.visible=enabled;this.axes.visible=enabled;this.invalidate();}
  frame(id:string|null){const mesh=id?this.meshes.get(id):undefined;const box=new THREE.Box3();if(mesh?.visible)box.setFromObject(mesh);else for(const m of this.meshes.values())if(m.visible)box.expandByObject(m);if(box.isEmpty()){box.expandByPoint(new THREE.Vector3(-1,0,-1));box.expandByPoint(new THREE.Vector3(1,1,1));}const center=box.getCenter(new THREE.Vector3());const radius=Math.max(box.getSize(new THREE.Vector3()).length()*.5,.2);const direction=this.camera.position.clone().sub(this.orbit.target).normalize();if(direction.lengthSq()<.001)direction.set(1,1,1).normalize();const fov=THREE.MathUtils.degToRad(this.camera.fov);const limitingFov=Math.min(fov,2*Math.atan(Math.tan(fov/2)*this.camera.aspect));const distance=Math.min(1500,radius/Math.sin(limitingFov/2)*1.2);this.orbit.target.copy(center);this.camera.position.copy(center).addScaledVector(direction,distance);this.orbit.update();this.invalidate();}
  async exportGLB():Promise<ArrayBuffer>{const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');const result=await new GLTFExporter().parseAsync(this.parent,{binary:true,onlyVisible:true});if(!(result instanceof ArrayBuffer))throw Error('Invalid export.');return result;}
}
