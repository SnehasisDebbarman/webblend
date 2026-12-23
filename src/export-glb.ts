import * as THREE from 'three';
/** Snapshots visible meshes immediately; viewport wireframe is a view setting, not an export mode. */
export async function exportSceneGLB(meshes:Iterable<THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>>):Promise<ArrayBuffer>{
  const snapshot=new THREE.Group();
  for(const mesh of meshes)if(mesh.visible){
    const clone=mesh.clone();clone.material=mesh.material.clone();clone.material.wireframe=false;snapshot.add(clone);
  }
  try{
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
    const result=await new GLTFExporter().parseAsync(snapshot,{binary:true,onlyVisible:true});
    if(!(result instanceof ArrayBuffer))throw Error('Invalid export.');
    return result;
  }finally{
    for(const mesh of snapshot.children)(mesh as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.dispose();
  }
}
