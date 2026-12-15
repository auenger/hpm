/* Shared local outfit effect preview: native meshes, texture atlases and frame
   curves. Particle transport is a lightweight web approximation, not the App's
   original simulation/shader engine. */
(() => {
 const T=THREE,catalog=window.outfitFxCatalog||{items:{},effects:{}};
 const textureCache=new Map(),textureLoader=new T.TextureLoader();
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
 function frame(curve,time,fallback){if(!curve?.length)return fallback;const next=curve.findIndex(([t])=>t>=time);if(next<=0)return curve[next===0?0:curve.length-1][1];const [a,x]=curve[next-1],[b,y]=curve[next],f=clamp((time-a)/(b-a||1),0,1);return Array.isArray(x)?x.map((v,i)=>mix(v,y[i],f)):mix(x,y,f)}
 function blend(value){return value===2?T.NormalBlending:T.AdditiveBlending}
 function rgba(value){return Array.isArray(value)&&value.length>=4?value.map(v=>clamp(v/255,0,1)):[1,1,1,1]}
 function paint(material,layer,t,fade=1){const white=[255,255,255,255],par=layer.colorPar?.length;
  const a=rgba(layer.colorType===1&&par?white:frame(layer.color,t,white)),b=rgba(frame(layer.colorPar,t,white));material.color.setRGB(a[1]*b[1],a[2]*b[2],a[3]*b[3]);material.opacity=clamp(a[0]*b[0]*fade,0,1)}
 async function atlas(spec){if(!textureCache.has(spec.url))textureCache.set(spec.url,textureLoader.loadAsync(spec.url).catch(error=>{textureCache.delete(spec.url);throw error}));const base=await textureCache.get(spec.url);return (spec.frames.length?spec.frames:[[0,0,1,1]]).map(rect=>{const t=base.clone();t.offset.set(rect[0],rect[1]);t.repeat.set(rect[2],rect[3]);t.encoding=T.sRGBEncoding;t.needsUpdate=true;return t})}
 function newMaterial(map,layer,sprite=false){return new (sprite?T.SpriteMaterial:T.MeshBasicMaterial)({map,color:0xffffff,transparent:true,opacity:0,depthWrite:false,depthTest:true,side:T.DoubleSide,blending:blend(layer.blend),toneMapped:false})}
 async function build(layer){const node=new T.Group();node.name='Outfit FX · '+layer.name;node.position.fromArray(layer.pos);node.visible=false;
  if(layer.kind==='Model'){
   const donor=(await new T.GLTFLoader().loadAsync(layer.model)).scene;const mats=[];
   const override=layer.shaderTextures?.Tex0?(await atlas(layer.shaderTextures.Tex0))[0]:null;
   const maskSpec=Object.values(layer.shaderTextures||{}).find(s=>s.source.includes('/mask/'));
   const mask=maskSpec?(await atlas(maskSpec))[0]:null;
   if(override){override.flipY=false;override.wrapS=override.wrapT=T.RepeatWrapping;override.needsUpdate=true}
   if(mask){mask.flipY=false;mask.wrapS=mask.wrapT=T.RepeatWrapping;mask.needsUpdate=true}
   node.userData.decalMaps=[override,mask].filter(Boolean);
   donor.traverse(o=>{if(!o.isMesh)return;const previous=o.material;const list=[previous].flat().map(m=>{const material=newMaterial(override||m.map||null,layer);if(mask&&mask!==override)material.alphaMap=mask;material.color.copy(m.color||new T.Color(0xffffff));mats.push(material);return material});o.material=Array.isArray(previous)?list:list[0];for(const m of [previous].flat())m.dispose();o.castShadow=false;o.receiveShadow=false});node.add(donor);
   if(layer.forward&&new T.Vector3(...layer.forward).lengthSq()>.01)node.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-layer.forward[0],layer.forward[1],layer.forward[2]).normalize());return {layer,node,mats,baseRotation:node.quaternion.clone()};
  }
  const maps=await atlas(layer.texture);node.userData.decalMaps=maps;
  if(layer.kind==='Sprite'){const flat=layer.dirType===2,material=newMaterial(maps[0],layer,!flat);const mesh=flat?new T.Mesh(new T.PlaneGeometry(1,1),material):new T.Sprite(material);if(flat){const normal=new T.Vector3(-layer.direction[0],layer.direction[1],layer.direction[2]).normalize();if(normal.lengthSq()>.01)mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal);mesh.position.y=.035}node.add(mesh);return {layer,node,maps,mesh,material};}
  const lifetime=clamp(Math.max(layer.minLife,layer.maxLife),.12,5),count=clamp(Math.ceil(Math.max(layer.rate,1)*lifetime)+2,2,24),particles=[];
  for(let i=0;i<count;i++){const material=newMaterial(maps[0],layer,true),sprite=new T.Sprite(material);sprite.visible=false;node.add(sprite);particles.push({sprite,material,age:Infinity,life:lifetime,start:new T.Vector3(),velocity:new T.Vector3(),size:1,spin:0,rotation:0,frame:0})}
  const plane=new T.Vector3(-layer.plane[0],layer.plane[1],layer.plane[2]);
  const orientation=new T.Quaternion();
  if(plane.lengthSq()>.001)orientation.setFromUnitVectors(new T.Vector3(0,1,0),plane.normalize());
  const acceleration=new T.Vector3(-layer.accel[0],layer.accel[1],layer.accel[2]);
  const direction=new T.Vector3(-layer.particleDir[0],layer.particleDir[1],layer.particleDir[2]);
  if(direction.lengthSq()<.001)direction.set(0,1,0);
  direction.normalize();
  return {layer,node,maps,particles,orientation,acceleration,direction,index:0,accumulator:0,emitting:false};
 }
 function spawn(state,progress){const {layer,particles}=state,p=particles[state.index++%particles.length];p.age=0;p.life=clamp(mix(Math.min(layer.minLife,layer.maxLife),Math.max(layer.minLife,layer.maxLife),Math.random()),.04,5);p.size=clamp(mix(Math.min(layer.minRadius,layer.maxRadius),Math.max(layer.minRadius,layer.maxRadius),Math.random()),.005,9);
  const angle=Math.random()*Math.PI*2,radius=clamp(Math.abs(frame(layer.radius,progress,0)),0,22),r=Math.sqrt(Math.random())*radius;
  p.start.set(Math.cos(angle)*r,(Math.random()-.5)*clamp(layer.emissionHeight,0,24),Math.sin(angle)*r).applyQuaternion(state.orientation);
  const low=frame(layer.velocityMin,progress,0),high=frame(layer.velocityMax,progress,0),speed=clamp(mix(low,high,Math.random()),-30,30);
  p.velocity.set(Math.cos(angle),0,Math.sin(angle)).applyQuaternion(state.orientation)
    .multiplyScalar(Math.abs(speed)*.18).addScaledVector(state.direction,speed);
  p.rotation=layer.randomRotate?Math.random()*Math.PI*2:T.MathUtils.degToRad(layer.initialAngle||0);p.spin=T.MathUtils.degToRad(clamp(frame(layer.spin,0,0),-720,720));p.frame=layer.randomFrame?Math.floor(Math.random()*state.maps.length):0;
  if(state.trail){
   if(!p.birth)p.birth=new T.Matrix4();
   p.birth.copy(state.node.matrixWorld);
  }
  p.sprite.visible=true;
 }
 function advance(state,dt,time,active){const {layer,node}=state,elapsed=time-layer.delay;const enabled=active&&elapsed>=0&&(layer.loop||elapsed<=layer.life);const progress=layer.loop?Math.max(0,elapsed%layer.life)/layer.life:clamp(elapsed/layer.life,0,1);
  if(state.particles){
   if(state.trail){
    node.updateWorldMatrix(true,false);
    state.inverse.copy(node.matrixWorld).invert();
   }
   const rate=clamp(layer.rate,0,80);
   if(enabled&&!state.emitting){
    state.accumulator=0;
    if(layer.emitAtBegin||rate>0)spawn(state,progress);
   }
   state.emitting=enabled;
   if(enabled){
    state.accumulator+=dt*rate;
    while(state.accumulator>=1){spawn(state,progress);state.accumulator-=1}
   }
   let living=false;
   for(const p of state.particles){
    p.age+=dt;
    if(p.age>=p.life){p.sprite.visible=false;continue}
    living=true;p.sprite.visible=true;
    const t=clamp(p.age/p.life,0,1),gravity=clamp(frame(layer.gravity,t,0),-30,30);
    p.sprite.position.copy(p.start).addScaledVector(p.velocity,p.age).addScaledVector(state.acceleration,gravity*p.age*p.age*.5);
    if(state.trail)p.sprite.position.applyMatrix4(p.birth).applyMatrix4(state.inverse);
    const scale=clamp(frame(layer.size,t,1),0,4),height=clamp(frame(layer.height,t,1),0,4),ratio=clamp(frame(layer.ratio,t,1),0,4);
    p.sprite.scale.set(p.size*2*scale*ratio,p.size*2*scale*height,1);
    p.material.rotation=p.rotation+p.spin*p.age;
    p.material.map=state.maps[(p.frame+Math.floor(t*Math.max(0,layer.spriteSpeed)*state.maps.length))%state.maps.length];
    paint(p.material,layer,t,Math.min(1,t*12,(1-t)*10));
   }
   node.visible=living||enabled;return;
  }
  node.visible=enabled;if(!enabled)return;
  if(state.mesh){const size=clamp(layer.spriteRadius*2*frame(layer.trackScale,progress,1),.06,36);state.mesh.scale.set(size,size,1);state.material.map=state.maps[Math.floor(progress*state.maps.length)%state.maps.length];paint(state.material,layer,progress,.88);return}
  const scale=clamp(frame(layer.scale,progress,1),.015,8);node.scale.set(...[0,1,2].map(i=>scale*clamp(frame(layer.axes[i],progress,1),.015,8)));
  if(layer.rotation){const r=layer.rotation,axis=new T.Vector3(r.axis[0],-r.axis[1],-r.axis[2]).normalize();if(axis.lengthSq()>.01)node.quaternion.setFromAxisAngle(axis,T.MathUtils.degToRad(mix(r.start,r.end,(Math.max(0,elapsed)/r.time)%1))).multiply(state.baseRotation)}
  const value=(names,fallback)=>{for(const name of names){if(layer.curves[name]||layer.params[name]!==undefined)return frame(layer.curves[name],progress,layer.params[name]??fallback)}return fallback};
  const color=rgba(value(['color','a_color','tint_color'],[255,255,255,255])),alpha=clamp(value(['AlphaMtl','alpha'],1),0,1),brightness=clamp(value(['brightness','a_brightness'],1),0,2);
  for(const material of state.mats){material.color.setRGB(color[1]*brightness,color[2]*brightness,color[3]*brightness);material.opacity=alpha*color[0];if(material.map){material.map.repeat.set(value(['tex_scalar_u','uv_scalar_u','a_scalar_u'],1)||1,value(['tex_scalar_v','uv_scalar_v','a_scalar_v'],1)||1);material.map.offset.set(value(['tex_offset_u','uv_offset_u'],0)+Math.max(0,elapsed)*value(['tex_speedx','a_speed_u'],0),value(['tex_offset_v','uv_offset_v'],0)+Math.max(0,elapsed)*value(['tex_speedy','a_speed_v'],0));}}
 }
 async function wand(path,loop){
  const layers=catalog.wandEffects?.[path]?.layers;
  if(!layers?.length)return null;
  const root=new T.Group();
  const results=await Promise.allSettled(layers.map(layer=>build(loop?layer:{...layer,loop:false})));
  const idle=results.filter(r=>r.status==='fulfilled').map(r=>r.value);
  if(!idle.length)return null;
  for(const state of idle)root.add(state.node);
  root.name='Wand FX: '+path;
  root.userData.outfitFx={idle,moving:[],time:0,moveTime:0,wasMoving:false};
  root.userData.wandParticles=true;
  return root;
 }
 async function create(id){const row=catalog.items[id];if(!row)return null;const root=new T.Group();root.name='Outfit FX: '+row.name;
  const load=async path=>{const layers=catalog.effects[path]?.layers||[];const results=await Promise.allSettled(layers.map(build));const ready=results.filter(r=>r.status==='fulfilled').map(r=>r.value);for(const state of ready)root.add(state.node);return ready};
  const [idle,moving]=await Promise.all([load(row.idle),load(row.move)]);
  for(const layer of moving)if(layer.particles){layer.trail=true;layer.inverse=new T.Matrix4()}
  root.userData.outfitFx={id,idle,moving,time:0,moveTime:0,wasMoving:false};return root;
 }
 function step(root,dt,moving=false){const state=root?.userData.outfitFx;if(!state||!Number.isFinite(dt))return;dt=clamp(dt,0,.1);state.time+=dt;if(moving&&!state.wasMoving)state.moveTime=0;else state.moveTime+=dt;state.wasMoving=moving;for(const layer of state.idle)advance(layer,dt,state.time,true);for(const layer of state.moving)advance(layer,dt,state.moveTime,moving)}
 function restart(root){const state=root?.userData.outfitFx;if(state){state.time=0;state.moveTime=0;state.wasMoving=false;for(const layer of [...state.idle,...state.moving]){layer.emitting=false;layer.node.visible=false;layer.accumulator=layer.index=0;for(const p of layer.particles||[]){p.age=Infinity;p.sprite.visible=false}}}}
 window.OutfitFX={create,wand,step,restart,info:id=>catalog.items[id],stats:catalog.stats};
})();
