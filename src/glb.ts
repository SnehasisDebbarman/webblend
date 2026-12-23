import * as THREE from 'three';
import {createMeshAsset,createObject,MAX_INDICES,MAX_OBJECTS,MAX_VERTICES,type MeshAsset,type SceneObject,type Vec3} from './model.ts';
export const MAX_GLB_BYTES=8*1024*1024;
export type Imported={objects:SceneObject[];assets:Record<string,MeshAsset>};
type GLTFDocument={asset?:{version?:string};buffers?:{uri?:string;byteLength:number}[];images?:unknown[];textures?:unknown[];extensionsRequired?:string[];extensionsUsed?:string[];materials?:{alphaMode?:string;emissiveFactor?:number[]}[];animations?:unknown[];skins?:unknown[];accessors?:{count:number;sparse?:unknown}[];meshes?:{primitives?:{mode?:number;targets?:unknown[]}[]}[];nodes?:{children?:number[]}[]};
/** Only self-contained, static, triangle GLB files are supported; reject external URI, image and compressed dependencies before parsing. */
export function preflightGLB(buffer:ArrayBuffer):void{
  if(buffer.byteLength<20||buffer.byteLength>MAX_GLB_BYTES)throw Error('GLB must be between 20 bytes and 8 MiB.');
  const v=new DataView(buffer);
  if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==buffer.byteLength)throw Error('Not a valid GLB 2.0 file.');
  const jsonLength=v.getUint32(12,true);
  if(jsonLength>1024*1024||jsonLength%4||jsonLength+20>buffer.byteLength||v.getUint32(16,true)!==0x4e4f534a)throw Error('Invalid or oversized GLB metadata.');
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)).trim()) as GLTFDocument;
  if(!data||data.asset?.version!=='2.0')throw Error('Unsupported glTF version.');
  if(data.images?.length||data.textures?.length||data.animations?.length||data.skins?.length||data.extensionsRequired?.length||data.extensionsUsed?.length)throw Error('Only static, untextured GLB files without glTF extensions are supported.');
  if(data.materials?.some(m=>(m.alphaMode!==undefined&&m.alphaMode!=='OPAQUE')||m.emissiveFactor?.some(v=>v!==0)))throw Error('Transparent or emissive materials are not supported.');
  if(!data.buffers||data.buffers.length!==1||data.buffers.some(b=>b.uri!==undefined||!Number.isInteger(b.byteLength)||b.byteLength<0||b.byteLength>MAX_GLB_BYTES))throw Error('GLB must contain one embedded binary buffer.');
  const binOffset=20+jsonLength;
  if(binOffset+8>buffer.byteLength||v.getUint32(binOffset+4,true)!==0x004e4942||v.getUint32(binOffset,true)+binOffset+8!==buffer.byteLength||data.buffers[0].byteLength>v.getUint32(binOffset,true))throw Error('Invalid GLB binary chunk.');
  if(!Array.isArray(data.accessors)||data.accessors.length>5000||data.accessors.some(a=>!Number.isInteger(a.count)||a.count<0||a.count>MAX_INDICES||a.sparse))throw Error('GLB accessor exceeds safe limits.');
  if(data.accessors.reduce((sum,a)=>sum+a.count,0)>MAX_VERTICES*12)throw Error('GLB attribute complexity exceeds safe limits.');
  if(!data.meshes?.length||data.meshes.length>MAX_OBJECTS||data.meshes.some(m=>!m.primitives?.length||m.primitives.some(p=>(p.mode!==undefined&&p.mode!==4)||p.targets?.length)))throw Error('Only static triangle meshes are supported.');
  if(data.meshes.reduce((n,m)=>n+(m.primitives?.length??0),0)>MAX_OBJECTS)throw Error('GLB primitive count exceeds the object limit.');
  const nodes=data.nodes??[];
  if(nodes.length>2000)throw Error('Too many GLB nodes.');
  const visiting=new Set<number>(),visited=new Set<number>();const parents=new Set<number>();
  const walk=(id:number,depth:number)=>{if(depth>100||visiting.has(id)||!Number.isInteger(id)||id<0||id>=nodes.length)throw Error('Invalid GLB node tree.');if(visited.has(id))return;visiting.add(id);for(const child of nodes[id].children??[]){if(parents.has(child))throw Error('GLB nodes must have one parent.');parents.add(child);walk(child,depth+1);}visiting.delete(id);visited.add(id);};
  for(let i=0;i<nodes.length;i++)walk(i,0);
}
export async function importGLB(buffer:ArrayBuffer):Promise<Imported>{
  preflightGLB(buffer);
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const manager=new THREE.LoadingManager();
  manager.setURLModifier(()=>{throw Error('External GLB dependencies are not allowed.');});
  const loaded=await new GLTFLoader(manager).parseAsync(buffer,'');
  const root=loaded.scene;root.updateMatrixWorld(true);
  const result:Imported={objects:[],assets:{}};
  let verts=0,indices=0;
  try{
    root.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      if(result.objects.length>=MAX_OBJECTS||node instanceof THREE.SkinnedMesh||Array.isArray(node.material)||!(node.material instanceof THREE.MeshStandardMaterial)||node.material.transparent||node.material.opacity!==1||node.material.vertexColors)throw Error('Unsupported mesh or material.');
      // Bake hierarchy transforms into static geometry, and center each mesh pivot.
      if(node.matrixWorld.determinant()<=0)throw Error('Mirrored or degenerate transforms are not supported.');
      const g=node.geometry.clone();
      try{
        const source=g.getAttribute('position');
        if(!source||source.itemSize!==3)throw Error('Missing mesh positions.');
        const count=source.count, indexCount=g.index?.count??count;
        verts+=count;indices+=indexCount;
        if(verts>MAX_VERTICES||indices>MAX_INDICES||indexCount%3)throw Error('GLB exceeds the scene geometry budget.');
        g.applyMatrix4(node.matrixWorld);
        g.computeBoundingBox();
        const center=g.boundingBox!.getCenter(new THREE.Vector3());
        g.translate(-center.x,-center.y,-center.z);
        if(!g.hasAttribute('normal'))g.computeVertexNormals();
        g.normalizeNormals();
        const p=g.getAttribute('position'),n=g.getAttribute('normal');
        const position=new Float32Array(count*3),normal=new Float32Array(count*3),index=new Uint32Array(indexCount);
        for(let i=0;i<count;i++){position.set([p.getX(i),p.getY(i),p.getZ(i)],3*i);normal.set([n.getX(i),n.getY(i),n.getZ(i)],3*i);}
        for(let i=0;i<indexCount;i++)index[i]=g.index?g.index.getX(i):i;
        const assetId=crypto.randomUUID(),obj=createObject('mesh');
        result.assets[assetId]=createMeshAsset(position,normal,index);
        obj.assetId=assetId;obj.name=(node.name||'Imported mesh').slice(0,80);obj.position=center.toArray() as Vec3;
        obj.color='#'+node.material.color.getHexString();obj.roughness=node.material.roughness;obj.metalness=node.material.metalness;
        result.objects.push(obj);
      }finally{g.dispose();}
    });
    if(!result.objects.length)throw Error('GLB contains no supported triangle meshes.');
    return result;
  }finally{
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    for(const scene of loaded.scenes){scene.traverse(obj=>{if(obj instanceof THREE.Mesh){geometries.add(obj.geometry);for(const m of Array.isArray(obj.material)?obj.material:[obj.material])materials.add(m);}});}
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
  }
}
