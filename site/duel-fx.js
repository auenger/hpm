// A small native SFX player: model layers, sprites, sprite sheets and particle emitters.
// Noise/refraction shaders and native track paths remain approximations in this first scene.
(function(scope){
 'use strict';
 const T=scope.THREE;
 function sample(frames,t,fallback){
  if(!frames?.length)return fallback;
  const i=frames.findIndex(f=>f[0]>=t);if(i===0)return frames[0][1];if(i<0)return frames[frames.length-1][1];
  const [ta,a]=frames[i-1],[tb,b]=frames[i],k=(t-ta)/(tb-ta||1);return Array.isArray(a)?a.map((v,j)=>v+(b[j]-v)*k):a+(b-a)*k
 }
 function tint(material,color,brightness=1){
  if(!Array.isArray(color))color=[255,255,255,255];
  else if(color.every(v=>v<=1))color=[color[3]*255,...color.slice(0,3).map(v=>v*255)];
  material.opacity=T.MathUtils.clamp(color[0]/255,0,1);material.color.setRGB(...color.slice(1,4).map(v=>Math.max(0,v/255*brightness)))
 }
 class NativeDuelFX{
  constructor(scene){this.scene=scene;this.effects=[];this.particles=[];this.geometries=new Map();this.textures=new Map();this.clock=0;this.spriteGeometry=new T.PlaneGeometry(2,2)}
  async load(){
   const response=await fetch('duel/effects.json');if(!response.ok)throw Error('魔咒特效暂时无法读取');this.catalog=await response.json();
   const layers=Object.values(this.catalog).flatMap(f=>f.layers),meshes=[...new Set(layers.map(l=>l.mesh).filter(Boolean))],textures=[...new Set(layers.map(l=>l.texture?.url).filter(Boolean))];
   const loader=new T.GLTFLoader(),tl=new T.TextureLoader();
   const jobs=[...meshes.map(url=>async()=>{const gltf=await loader.loadAsync(url);gltf.scene.traverse(o=>{if(o.isMesh){this.geometries.set(url,o.geometry);o.material.dispose()}})}),...textures.map(url=>async()=>{const t=await tl.loadAsync(url);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;this.textures.set(url,t)})];
   let index=0;await Promise.all(Array.from({length:8},async()=>{while(index<jobs.length)await jobs[index++]()}));return this
  }
  material(layer,sprite=false){
   const texture=this.textures.get(layer.texture?.url)?.clone();if(texture){texture.flipY=layer.type!=='Model';texture.needsUpdate=true}
   // Native model blend modes are shader-specific. Additive light preserves the
   // black-backed spell textures; alpha-blended sprites retain smoke and soft edges.
   const opts={map:texture,transparent:true,depthWrite:false,depthTest:true,color:0xffffff,opacity:0,blending:layer.type!=='Model'&&layer.blend===7?T.NormalBlending:T.AdditiveBlending,toneMapped:false};
   if(!sprite)opts.side=T.DoubleSide;
   return new (sprite?T.SpriteMaterial:T.MeshBasicMaterial)(opts)
  }
  spawn(name,origin,{duration=1.5,scale=1,follow=null}={}){
   const source=this.catalog[name];if(!source)return null;
   const root=new T.Group();root.position.copy(origin);root.scale.setScalar(scale);this.scene.add(root);
   const effect={name,root,age:0,duration,parts:[],follow};
   for(const layer of source.layers){
    if(layer.type==='PolyTube')continue; // Moving spells also get a continuous world-space trail in the view.
    if(layer.type==='ParticleSystem'){effect.parts.push({layer,emitted:0});continue}
    const mat=this.material(layer,layer.type==='Sprite'&&layer.dirType!==2);let object;
    if(layer.type==='Model')object=new T.Mesh(this.geometries.get(layer.mesh),mat);
    else if(layer.dirType===2){object=new T.Mesh(this.spriteGeometry,mat);object.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...layer.direction).normalize());object.scale.setScalar(layer.radius)}
    else {object=new T.Sprite(mat);object.scale.setScalar(layer.radius*2)}
    const anchor=new T.Group();anchor.position.fromArray(layer.pos);
    if(layer.forward)anchor.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-layer.forward[0],layer.forward[1],layer.forward[2]).normalize());
    anchor.add(object);root.add(anchor);effect.parts.push({layer,anchor,object,mat,base:anchor.quaternion.clone()})
   }
   this.effects.push(effect);return effect
  }
  stop(effect){if(effect)effect.duration=Math.min(effect.duration,effect.age+.12)}
  clear(){for(const e of this.effects)this.disposeEffect(e);this.effects=[];for(const p of this.particles)this.disposeParticle(p);this.particles=[]}
  disposeEffect(e){e.root.parent?.remove(e.root);for(const p of e.parts){p.mat?.map?.dispose();p.mat?.dispose()}}
  disposeParticle(p){p.sprite.parent?.remove(p.sprite);p.sprite.material.map?.dispose();p.sprite.material.dispose()}
  sheet(mat,layer,t){
   if(!mat.map||!layer.texture?.frames.length)return;
   const frames=layer.texture.frames,f=frames[Math.floor(t*Math.max(layer.fps,12))%frames.length];mat.map.offset.set(f[0],f[1]);mat.map.repeat.set(f[2],f[3])
  }
  emitParticle(effect,part,progress){
   if(this.particles.length>=240||!part.layer.texture)return;
   const l=part.layer,mat=this.material(l,true),sprite=new T.Sprite(mat),spread=Number(sample(l.emissionRadius,progress,3))||3;
   // Randomness is visual only; it never enters combat decisions.
   const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*Math.min(30,spread);
   sprite.position.set(l.pos[0]+Math.cos(a)*r,l.pos[1],l.pos[2]+Math.sin(a)*r);effect.root.localToWorld(sprite.position);
   const size=Math.min(12,l.particleRadius)*effect.root.scale.x*2;sprite.scale.setScalar(size);
   this.scene.add(sprite);this.particles.push({sprite,layer:l,age:0,life:Math.min(2,Math.max(.15,l.particleLife)),size,velocity:new T.Vector3((Math.random()-.5)*6,Math.min(22,Math.abs(Number(sample(l.velocity,progress,5))))+2,(Math.random()-.5)*6)})
  }
  update(dt){
   this.clock+=dt;
   for(const effect of this.effects){
    effect.age+=dt;if(effect.follow)effect.follow(effect.root);effect.root.updateMatrixWorld(true);
    for(const part of effect.parts){
     const l=part.layer,elapsed=effect.age-l.delay,active=elapsed>=0&&(l.loop||elapsed<=l.life),progress=l.loop?(Math.max(0,elapsed)%l.life)/l.life:T.MathUtils.clamp(elapsed/l.life,0,1);
     if(l.type==='ParticleSystem'){
      if(active){part.emitted+=dt*Math.min(25,l.pps);while(part.emitted>=1){this.emitParticle(effect,part,progress);part.emitted--}}continue
     }
     part.anchor.visible=active;if(!active)continue;
     const scalar=sample(l.scale,progress,1);part.anchor.scale.set(...[0,1,2].map(i=>scalar*sample(l.axes[i],progress,1)));
     if(l.rotation){const r=l.rotation,axis=new T.Vector3(r.axis[0],-r.axis[1],-r.axis[2]).normalize();part.anchor.quaternion.copy(part.base).multiply(new T.Quaternion().setFromAxisAngle(axis,T.MathUtils.degToRad(r.start+(r.end-r.start)*elapsed/Math.max(.01,r.time))))}
     const get=(names,fallback)=>{const n=names.find(k=>l.tracks[k]||l.params[k]!==undefined);return n?sample(l.tracks[n],progress,l.params[n]??fallback):fallback};
     const color=get(['color','a_color','tint_color'],sample(l.color,progress,[255,255,255,255]));
     tint(part.mat,color,Math.min(3,get(['brightness','a_brightness'],1)));
     part.mat.opacity*=get(['AlphaMtl','alpha'],1)*Math.min(1,Math.max(0,(effect.duration-effect.age)/.16));
     if(part.mat.map){
      this.sheet(part.mat,l,elapsed);
      if(!l.texture?.frames.length){
       const columns=Math.round(get(['u'],0)),rows=Math.round(get(['v'],0));
       if(columns>0&&rows>0){
        const frame=Math.floor(Math.max(0,get(['sequence_fps'],elapsed*16)))%(columns*rows);
        part.mat.map.repeat.set(1/columns,1/rows);part.mat.map.offset.set((frame%columns)/columns,Math.floor(frame/columns)/rows)
       }else{
        part.mat.map.repeat.set(get(['tex_scalar_u','a_scalar_u','uv_scalar_u'],1)||1,get(['tex_scalar_v','a_scalar_v','uv_scalar_v'],1)||1);part.mat.map.offset.set(get(['tex_offset_u','a_tex_offset_u','uv_offset_u'],0)+elapsed*get(['tex_speedx','a_speed_u'],0),get(['tex_offset_v','a_tex_offset_v','uv_offset_v'],0)+elapsed*get(['tex_speedy','a_speed_v'],0))
       }
      }
     }
    }
   }
   this.effects=this.effects.filter(e=>{if(e.age>=e.duration){this.disposeEffect(e);return false}return true});
   this.particles=this.particles.filter(p=>{
    p.age+=dt;if(p.age>=p.life){this.disposeParticle(p);return false}
    p.sprite.position.addScaledVector(p.velocity,dt);const t=p.age/p.life;p.sprite.scale.setScalar(p.size*sample(p.layer.particleScale,t,1));
    tint(p.sprite.material,sample(p.layer.particleColor,t,sample(p.layer.color,t,[255,255,255,255])));p.sprite.material.opacity*=Math.min(1,(1-t)*3);this.sheet(p.sprite.material,p.layer,p.age);return true
   })
  }
  dispose(){this.clear();for(const g of this.geometries.values())g.dispose();for(const t of this.textures.values())t.dispose();this.spriteGeometry.dispose()}
 }
 scope.NativeDuelFX=NativeDuelFX;
})(window);
