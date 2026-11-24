import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const c=vm.createContext({console,keyBone:n=>n.toLowerCase()});
for(const file of ['vendor/three/three.min.js','theme/face-materials.js','theme/wand-fx.js'])vm.runInContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),c);
test('face presets move the head and separately skinned eye together',()=>{
 const T=c.THREE,root=new T.Bone(),eye=new T.Bone();root.name='head';eye.name='eye';root.add(eye);eye.position.x=2;root.updateMatrixWorld(true);
 const skeleton=new T.Skeleton([root,eye]);skeleton.calculateInverses();
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([2,1,0],3));geometry.setAttribute('normal',new T.Float32BufferAttribute([0,1,0],3));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute([1,0,0,0],4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0],4));
 const mesh=new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());mesh.bind(skeleton);mesh.morphTargetInfluences=[1];
 c.reshapeFace(mesh,{head:new T.Matrix4().makeTranslation(0,3,0).toArray()});
 assert.deepEqual([...mesh.geometry.attributes.position.array],[2,4,0]);assert.deepEqual(mesh.morphTargetInfluences,[0]);
 assert.deepEqual([...geometry.attributes.position.array],[2,1,0]);
});
test('RGBA dye masks retain red-channel data when alpha is zero',()=>{
 c.imagePixels=()=>({canvas:{width:1,height:1},ctx:{putImageData(p){c.result=p.data}},pixels:{data:new Uint8ClampedArray([128,128,128,255])}});
 c.tintNativeImage({}, {width:1,height:1,data:new Uint8Array([255,0,0,0])},{TintColorR:[1,0,0]});
 assert.equal(c.result[0],255);assert.equal(c.result[1],0);assert.equal(c.result[2],0);assert.equal(c.result[3],255);
});
test('a native head without Tex0 uses its skin tint texture instead of a white material',async()=>{
 c.window=c;c.faceRuntime={makeup:{}};
 const texture=new c.THREE.Texture({width:512,height:512});let requested;
 c.componentTexture=async key=>{requested=key;return texture};
 const head=new c.THREE.Group(),mesh=new c.THREE.Mesh(new c.THREE.BufferGeometry(),new c.THREE.MeshStandardMaterial());
 mesh.userData.faceRole='skin';mesh.userData.faceShader={BaseFaceColorTintMap:'native-skin'};head.add(mesh);
 await c.applyNativeFaceAppearance(head,new Map(),'male',new Map());
 assert.equal(requested,'native-skin');assert.equal(mesh.material.map,texture);
 assert.equal(mesh.material.userData.appearanceBase,texture);
});
test('wand scale and opacity obey native keyframes and lifetime',()=>{
 const T=c.THREE,group=new T.Group(),mat=new T.MeshBasicMaterial();
 group.userData.nativeEffect={time:0,materials:[mat],layer:{delay:1,life:2,loop:false,scale:[[0,.01],[1,.05]],axes:[],params:{},tracks:{AlphaMtl:[[0,0],[1,1]]}}};
 c.stepNativeEffect(group,.5);assert.equal(group.visible,false);
 c.stepNativeEffect(group,1.5);assert.ok(Math.abs(group.scale.x-.03)<1e-8);assert.equal(mat.opacity,.5);
 c.stepNativeEffect(group,2);assert.equal(group.visible,false);
});
