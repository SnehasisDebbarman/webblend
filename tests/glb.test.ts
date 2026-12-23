import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importGLB,preflightGLB} from '../src/glb.ts';
import {blank,validateProject,decodeBytes} from '../src/model.ts';

function fixture(change?:(json:Record<string,any>)=>void):ArrayBuffer {
  const position=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const indices=new Uint16Array([0,1,2]);
  const binary=new Uint8Array(44);
  binary.set(new Uint8Array(position.buffer),0);binary.set(new Uint8Array(indices.buffer),36);
  const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'Triangle',translation:[2,3,4]}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1,mode:4,material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[1,0,0,1],roughnessFactor:.5,metallicFactor:.2}}],buffers:[{byteLength:42}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962},{buffer:0,byteOffset:36,byteLength:6,target:34963}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},{bufferView:1,componentType:5123,count:3,type:'SCALAR'}]};
  change?.(json);
  const encoded=new TextEncoder().encode(JSON.stringify(json));const length=Math.ceil(encoded.length/4)*4;
  const total=12+8+length+8+binary.length,buffer=new ArrayBuffer(total),view=new DataView(buffer),bytes=new Uint8Array(buffer);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,length,true);view.setUint32(16,0x4e4f534a,true);
  bytes.fill(32,20,20+length);bytes.set(encoded,20);view.setUint32(20+length,binary.length,true);view.setUint32(24+length,0x004e4942,true);bytes.set(binary,28+length);return buffer;
}
test('real binary GLB imports geometry, world position, and opaque PBR material',async()=>{
  const result=await importGLB(fixture());assert.equal(result.objects.length,1);const o=result.objects[0],asset=result.assets[o.assetId!];
  assert.equal(o.name,'Triangle');assert.deepEqual(o.position,[2.5,3.5,4]);assert.equal(o.color,'#ff0000');assert.equal(o.roughness,.5);assert.equal(o.metalness,.2);
  assert.equal(asset.vertexCount,3);assert.equal(asset.indexCount,3);assert.deepEqual(Array.from(new Uint32Array(decodeBytes(asset.index,12))),[0,1,2]);
  assert.deepEqual(validateProject({...blank(),...result}).objects,[o]);
});
test('GLB rejects malformed headers and external dependencies before parsing',()=>{
  assert.throws(()=>preflightGLB(new ArrayBuffer(30)),/valid GLB/);
  assert.throws(()=>preflightGLB(fixture(j=>j.buffers[0].uri='https://example.com/mesh.bin')),/embedded/);
  assert.throws(()=>preflightGLB(fixture(j=>j.images=[{uri:'https://example.com/image.png'}])),/untextured/);
  assert.throws(()=>preflightGLB(fixture(j=>j.extensionsRequired=['KHR_draco_mesh_compression'])),/extensions/);
  assert.throws(()=>preflightGLB(fixture(j=>j.accessors[0].count=1_000_000)),/safe limits/);
});
test('GLB rejects non-triangles, cycles, unsupported material features',()=>{
  assert.throws(()=>preflightGLB(fixture(j=>j.meshes[0].primitives[0].mode=1)),/triangle/);
  assert.throws(()=>preflightGLB(fixture(j=>j.nodes[0].children=[0])),/node tree/);
  assert.throws(()=>preflightGLB(fixture(j=>j.materials[0].alphaMode='BLEND')),/Transparent/);
});

import * as THREE from 'three';
import {exportSceneGLB} from '../src/export-glb.ts';
test('visible scene meshes export as solid triangles and reimport with material/transform intact',async()=>{
  // Browser FileReader is the only DOM API the binary Three exporter requires here.
  class BinaryReader {
    result:ArrayBuffer|null=null;
    onloadend:(()=>void)|null=null;
    readAsArrayBuffer(blob:Blob){void blob.arrayBuffer().then(buffer=>{this.result=buffer;this.onloadend?.();});}
  }
  Object.defineProperty(globalThis,'FileReader',{value:BinaryReader,configurable:true});
  const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshStandardMaterial({color:'#e0b27e',roughness:.55,metalness:.1,wireframe:true});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='Exported Box';mesh.position.set(1,2,3);mesh.scale.set(2,1,1);
  const hidden=mesh.clone();hidden.name='Hidden';hidden.visible=false;
  try{
    const result=await exportSceneGLB([mesh,hidden]);assert.equal(material.wireframe,true);
    const imported=await importGLB(result);assert.equal(imported.objects.length,1);assert.equal(imported.objects[0].name,'Exported_Box');
    assert.deepEqual(imported.objects[0].position,[1,2,3]);assert.equal(imported.objects[0].color,'#e0b27e');
    assert.equal(imported.assets[imported.objects[0].assetId!].indexCount,36);
  }finally{geometry.dispose();material.dispose();}
});
