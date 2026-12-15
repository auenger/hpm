// Native stone soldier meshes and animation, with a separate skeleton for every instance.
(function(scope){
 'use strict';
 const T=scope.THREE;
 function cloneRig(source){
  const root=source.clone(true),original=[],copies=[];source.traverse(o=>original.push(o));root.traverse(o=>copies.push(o));
  const byOriginal=new Map(original.map((o,i)=>[o,copies[i]]));
  for(let i=0;i<original.length;i++)if(original[i].isSkinnedMesh){
   const mesh=copies[i];mesh.skeleton=original[i].skeleton.clone();mesh.skeleton.bones=original[i].skeleton.bones.map(b=>byOriginal.get(b));
   mesh.bindMatrix.copy(original[i].bindMatrix);mesh.bind(mesh.skeleton,mesh.bindMatrix);mesh.frustumCulled=false
  }
  return root
 }
 class DuelStoneView{
  constructor(scene,config){this.scene=scene;this.config=config;this.instances=new Map();this.assets=[]}
  async load(){const loader=new T.GLTFLoader();this.assets=await Promise.all(this.config.parts.map(p=>loader.loadAsync(p)));return this}
  add(unit){
   const root=new T.Group();root.scale.setScalar(this.config.scale);root.position.set(unit.x,0,unit.z);this.scene.add(root);
   const parts=this.assets.map(asset=>{const object=cloneRig(asset.scene);SceneLighting.mark(object);object.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()});root.add(object);return {object,mixer:new T.AnimationMixer(object),clips:new Map(asset.animations.map(c=>[c.name,c])),action:null}});
   const view={root,parts,phase:'',phaseAt:-1,flash:0,reaction:0};this.instances.set(unit.id,view);this.animate(view,unit);return view
  }
  animate(view,unit){
   if(view.phase===unit.phase&&view.phaseAt===unit.phaseAt)return;
   const name={moving:'run',attacking:'attack',dead:'die',taunting:'taunt',born:'born',idle:'idle'}[unit.phase]||'idle';
   const loop=name==='idle'||name==='run';
   for(const part of view.parts){
    const clip=part.clips.get(name)||part.clips.get('idle');part.action?.fadeOut(.12);const action=part.mixer.clipAction(clip);
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);action.setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);action.clampWhenFinished=!loop;action.fadeIn(.12).play();part.action=action
   }
   view.phase=unit.phase;view.phaseAt=unit.phaseAt
  }
  hit(id){
   const view=this.instances.get(id);if(!view)return;view.flash=.22;
   // A hit reaction never cancels an attack, birth, taunt or death animation.
   if(!['moving','idle'].includes(view.phase))return;
   view.reaction=.32;
   for(const part of view.parts){const clip=part.clips.get('hit');if(!clip)continue;part.action?.fadeOut(.06);const action=part.mixer.clipAction(clip);action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.fadeIn(.06).play();part.action=action}
  }
  update(units,dt){
   const present=new Set(units.map(u=>u.id));for(const id of this.instances.keys())if(!present.has(id))this.remove(id);
   for(const unit of units){
    const view=this.instances.get(unit.id)||this.add(unit);view.root.position.set(unit.x,0,unit.z);view.root.rotation.y=unit.angle;
    if(view.reaction>0){view.reaction=Math.max(0,view.reaction-dt);if(view.phase!==unit.phase||view.reaction===0){view.reaction=0;view.phase=''}}
    if(!view.reaction)this.animate(view,unit);view.flash=Math.max(0,view.flash-dt);
    for(const p of view.parts){p.mixer.update(dt);p.object.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())m.emissive?.setRGB(view.flash*.6,view.flash*.2,view.flash*.05)})}
   }
  }
  remove(id){const view=this.instances.get(id);if(!view)return;view.root.parent?.remove(view.root);for(const p of view.parts){p.mixer.stopAllAction();p.mixer.uncacheRoot(p.object);p.object.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();if(o.isMesh)for(const m of [o.material].flat())m.dispose()})}this.instances.delete(id)}
  clear(){for(const id of [...this.instances.keys()])this.remove(id)}
  dispose(){this.clear();const geometries=new Set(),materials=new Set(),textures=new Set();for(const asset of this.assets)asset.scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [o.material].flat().filter(Boolean)){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value)}});for(const t of textures)t.dispose();for(const m of materials)m.dispose();for(const g of geometries)g.dispose()}
 }
 scope.DuelStoneView=DuelStoneView;
})(window);
