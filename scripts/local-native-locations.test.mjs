import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import test from 'node:test';
import {indexGround} from '../local/castle-ground.js';

const root=new URL('../',import.meta.url);
const catalog=JSON.parse(readFileSync(new URL('local/native-locations.json',root)));
const output=new URL('release-build/native-locations/',root);
const manifest=name=>JSON.parse(readFileSync(new URL(name,output)));
test('native destinations resolve their SCN, actual walk surface, glTF textures and baked atlases',()=>{
 const checkedMeshes=new Set();
 for(const place of catalog){
  const data=manifest(place.id+'.json');
  assert.ok(existsSync(new URL('originals/'+data.source,root)),data.source);
  assert.ok(data.groups.length && data.views.length,place.id);
  const bytes=readFileSync(new URL(data.ground,output));
  const floor=indexGround(new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4),-Infinity);
  const [x,y,z]=data.spawn;
  assert.ok(Math.abs(floor(x,z,y+.25)-y)<.25,place.id+' spawn');
  for(const file of data.lighting.probe)assert.ok(existsSync(new URL(file,output)),file);
  for(const g of data.groups){
   assert.ok(g.matrices.every(m=>m.length===16&&m.every(Number.isFinite)),g.name);
   if(g.light)assert.ok(existsSync(new URL(g.light.image,output)),g.light.image);
   if(checkedMeshes.has(g.file))continue;
   checkedMeshes.add(g.file);
   const glb=readFileSync(new URL(g.file,output));
   const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
   for(const image of doc.images||[])assert.ok(existsSync(new URL(image.uri,output)),image.uri);
  }
 }
});
