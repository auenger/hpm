/* Portable magic practice for exploration: reuses the project's existing duel
   animations and effects without tying the scene to the arena combat simulation. */
(function(scope){
 'use strict';
 const T=scope.THREE;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const ranges={fire:48,bolt:58,shield:0,stone:35};
 function limitTarget(from,target,range,valid){
  const goal=target.clone();goal.y=from.y;
  const d=goal.clone().sub(from),length=d.length();if(length>range)goal.copy(from).addScaledVector(d,range/length);
  const distance=goal.distanceTo(from),n=Math.max(1,Math.ceil(distance/.8));let best=from.clone();
  for(let i=1;i<=n;i++){const q=from.clone().lerp(goal,i/n);if(!valid(q))break;best=q}return best
 }
 function summonPoints(player,aim,valid){
  const dx=aim.x-player.x,dz=aim.z-player.z,dir=new T.Vector3(dx,0,dz);
  if(dir.lengthSq()<.001)dir.set(0,0,1);dir.normalize();
  const right=new T.Vector3(dir.z,0,-dir.x),points=[];
  for(const sign of [-1,1]){
   for(const [side,forward] of [[8,0],[6,-4],[10,-7],[5,-10],[10,-13],[6,-16]]){
    const q=aim.clone().addScaledVector(right,side*sign).addScaledVector(dir,forward);
    if(q.distanceTo(player)>=7&&valid(q)&&[[-3,0],[3,0],[0,-3],[0,3]].every(([x,z])=>valid(q.clone().add(new T.Vector3(x,0,z))))&&points.every(p=>p.distanceTo(q)>=10)){points.push(q);break}
   }
  }
  return points
 }
 function disposeObject(root){if(!root)return;root.parent?.remove(root);root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}
 function makeShield(){
  const mat=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0}},
   vertexShader:'varying vec3 n; varying vec3 v; varying vec3 p; void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);n=normalize(normalMatrix*normal);v=normalize(-mv.xyz);p=position;gl_Position=projectionMatrix*mv;}',
   fragmentShader:'varying vec3 n; varying vec3 v; varying vec3 p; uniform float time; void main(){float rim=pow(1.0-abs(dot(normalize(n),normalize(v))),2.3);float wave=pow(max(0.,sin(p.y*1.15-time*3.)),16.)*.10;gl_FragColor=vec4(mix(vec3(.22,.53,.74),vec3(.65,.94,1.),rim),.025+rim*.43+wave);}'});
  const mesh=new T.Mesh(new T.SphereGeometry(16,40,24,0,Math.PI*2,0,Math.PI*.56),mat);mesh.name='漫游防护魔法';return mesh
 }
 function wandTip(actor){
  actor.root.updateMatrixWorld(true);
  const wand=actor.wand,grip=new T.Vector3();
  if(wand){wand.getWorldPosition(grip);const box=new T.Box3().setFromObject(wand);
   if(!box.isEmpty()){const center=box.getCenter(new T.Vector3()),offset=center.clone().sub(grip).multiplyScalar(1.8);if(offset.length()>8)offset.setLength(8);return grip.add(offset)}
  }
  return actor.root.localToWorld(new T.Vector3(2,10,3))
 }
 class TourMagic{
  constructor({scene,actor,position,valid,ground,announce,beginCast,onChange}){
   Object.assign(this,{scene,actor,position,valid,ground,announce,beginCast,onChange});
   this.cards=[];this.ready=false;this.pending=null;this.equipped=false;this.selected=null;this.aim=null;this.casting=null;this.projectiles=[];this.shield=null;this.units=[];this.age=0;this.serial=0;this.totalCasts=0;
   this.marker=new T.Mesh(new T.RingGeometry(.86,1,56),new T.MeshBasicMaterial({color:0xe0c18b,transparent:true,opacity:.75,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
   this.marker.rotation.x=-Math.PI/2;this.marker.visible=false;scene.add(this.marker);
  }
  async load(){
   if(this.ready)return this;if(this.pending)return this.pending;
   this.pending=(async()=>{
    const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error('魔法资源暂不可用：'+path);return r.json()};
    this.fx=new scope.NativeDuelFX(this.scene);
    try{
     const config=await read('duel/catalog.json'),stone=await read(config.stone);
     this.cards=config.cards;this.stoneConfig=stone;this.stoneView=new scope.DuelStoneView(this.scene,stone);
     await Promise.all([this.fx.load(),this.stoneView.load()]);this.ready=true;
     if(this.equipped){this.selected??=this.cards[0].id;this.announce('选择魔咒，点击地面或按 E 施放')}
    }catch(error){this.fx?.dispose();this.stoneView?.dispose();this.fx=null;this.stoneView=null;this.ready=false;this.announce('魔法资源加载失败，重新拔出魔杖可重试');console.warn(error)}
    finally{this.pending=null;this.onChange()}
    return this
   })();this.onChange();return this.pending
  }
  get selectedCard(){return this.cards.find(c=>c.id===this.selected)||null}
  syncActor(){const a=this.actor();if(a?.wand)a.wand.visible=this.equipped}
  equip(value){
   this.equipped=Boolean(value);if(!this.equipped){this.selected=null;this.aim=null;this.marker.visible=false;this.cancelCast();this.announce('魔杖已收起 · 自由移动')}
   else{if(this.ready)this.selected??=this.cards[0]?.id;else{this.announce('正在准备魔咒…');this.load()}if(this.ready)this.announce('选择魔咒，点击地面或按 E 施放')}
   this.syncActor();this.onChange()
  }
  select(id){if(this.casting)return;if(!this.equipped)this.equip(true);if(!this.ready)return;if(!this.cards.some(c=>c.id===id))return;this.selected=id;this.aim=null;this.announce(this.selectedCard.name+' · 点击地面施法');this.onChange()}
  moveMode(){this.selected=null;this.aim=null;this.marker.visible=false;this.announce(this.equipped?'持杖漫游 · 点击地面移动':'自由移动');this.onChange()}
  defaultTarget(){const pos=this.position().clone(),a=this.actor();return pos.add(new T.Vector3(Math.sin(a?.root.rotation.y||0)*24,0,Math.cos(a?.root.rotation.y||0)*24))}
  target(raw,card=this.selectedCard){
   const start=this.position().clone();start.y=this.ground();
   return card?.kind==='shield'?start:limitTarget(start,(raw||this.defaultTarget()),ranges[card?.kind]||40,this.valid)
  }
  point(raw){this.aim=raw?.clone()||null;this.updateMarker()}
  updateMarker(){
   const card=this.selectedCard;this.marker.visible=Boolean(this.equipped&&this.ready&&card&&!this.casting&&(this.aim||card.kind==='shield'));
   if(!this.marker.visible)return;const p=this.target(this.aim,card);this.marker.position.set(p.x,this.ground()+.12,p.z);this.marker.scale.setScalar(card.kind==='shield'?16:card.kind==='fire'?7:card.kind==='stone'?5:2.5);this.marker.material.color.set(card.color)
  }
  cast(raw=null){
   const a=this.actor(),card=this.selectedCard;
   if(!a||!this.equipped||!this.ready||!card||this.casting)return false;
   const at=this.target(raw||this.aim,card),start=this.position().clone();start.y=this.ground();
   if(card.kind!=='shield'&&at.distanceTo(start)<3){this.announce('前方空间不足，请选一个更开阔的位置');return false}
   const summons=card.kind==='stone'?summonPoints(start,at,this.valid):null;
   if(summons&&!summons.length){this.announce('这里没有足够的召唤空间');return false}
   const angle=card.kind==='shield'?a.root.rotation.y:Math.atan2(at.x-start.x,at.z-start.z);
   a.root.rotation.y=angle;this.casting={card,at,start,summons,angle,elapsed:0,released:false};
   this.beginCast(card,angle);this.marker.visible=false;this.announce(card.name+' · 施法中');this.onChange();return true
  }
  cancelCast(){if(this.casting){this.casting=null;this.onChange()}}
  release(cast){
   cast.released=true;this.totalCasts++;const {card,at,start,angle}=cast,a=this.actor();if(!a)return;
   this.announce(card.name+' · 已释放');
   if(card.kind==='shield'){
    this.removeShield(false);
    const mesh=makeShield();mesh.position.copy(start);this.scene.add(mesh);
    const follow=o=>o.position.set(this.position().x,this.ground(),this.position().z);
    this.fx.spawn('shieldBorn',start,{duration:.95,scale:.28,follow});
    const effect=this.fx.spawn('shieldIdle',start,{duration:7,scale:.28,follow});
    this.shield={mesh,effect,remaining:7};return
   }
   const tip=wandTip(a),effect=this.fx.spawn(card.kind==='stone'?'stoneCast':card.kind==='fire'?'fireCast':'boltCast',start,{duration:.75,scale:.38});
   if(effect)effect.root.rotation.y=angle;
   if(card.kind==='stone'){
    this.stoneView.clear();this.units=[];
    for(const p of cast.summons){this.fx.spawn('stoneBorn',p,{duration:3.5,scale:.55});this.units.push({id:'tour-guardian-'+(++this.serial),x:p.x,z:p.z,angle,phase:'born',phaseAt:this.age,age:0})}
    return
   }
   const color=new T.Color(card.color),root=new T.Group();root.position.copy(tip);this.scene.add(root);
   const orb=new T.Mesh(new T.SphereGeometry(.54,12,10),new T.MeshBasicMaterial({color,toneMapped:false}));root.add(orb);
   const glow=new T.Mesh(new T.SphereGeometry(1.0,12,10),new T.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));root.add(glow);
   const dest=at.clone().add(new T.Vector3(0,card.kind==='fire'?1:6,0)),duration=clamp(tip.distanceTo(dest)/(card.kind==='fire'?48:90),.22,.85),anim=this.fx.spawn(card.kind==='fire'?'fireFly':'boltFly',tip,{duration:duration+.15,scale:.32,follow:o=>{o.position.copy(root.position);o.rotation.y=angle}});
   const geo=new T.BufferGeometry(),vertices=new Float32Array(36);geo.setAttribute('position',new T.BufferAttribute(vertices,3));geo.setDrawRange(0,0);
   const trail=new T.Line(geo,new T.LineBasicMaterial({color,transparent:true,opacity:.85,depthWrite:false,toneMapped:false}));trail.frustumCulled=false;this.scene.add(trail);
   this.projectiles.push({root,anim,trail,history:[],from:tip,to:dest,at,card,age:0,duration})
  }
  removeProjectile(p){this.fx?.stop(p.anim);disposeObject(p.root);disposeObject(p.trail)}
  removeShield(effect=true){
   if(!this.shield)return;const p=this.shield.mesh.position.clone();this.fx?.stop(this.shield.effect);disposeObject(this.shield.mesh);this.shield=null;if(effect)this.fx?.spawn('shieldEnd',p,{duration:1,scale:.28})
  }
  tick(dt){
   if(!this.ready)return;this.age+=dt;
   if(this.casting){
    const c=this.casting;c.elapsed+=dt;if(!c.released&&c.elapsed>=c.card.releaseTime)this.release(c);
    if(c.elapsed>=c.card.castTime){this.casting=null;this.onChange()}
   }
   this.projectiles=this.projectiles.filter(p=>{
    p.age+=dt;const t=clamp(p.age/p.duration,0,1);p.root.position.lerpVectors(p.from,p.to,t);if(p.card.kind==='fire')p.root.position.y+=Math.sin(t*Math.PI)*5;
    p.root.rotation.y=Math.atan2(p.to.x-p.from.x,p.to.z-p.from.z);p.history.unshift(p.root.position.clone());if(p.history.length>12)p.history.pop();
    const attr=p.trail.geometry.attributes.position;p.history.forEach((q,i)=>attr.setXYZ(i,q.x,q.y,q.z));attr.needsUpdate=true;p.trail.geometry.setDrawRange(0,p.history.length);
    if(t<1)return true;this.removeProjectile(p);const impact=p.at.clone();if(p.card.kind==='bolt')impact.y+=3;this.fx.spawn(p.card.kind==='fire'?'fireHit':'boltHit',impact,{duration:p.card.kind==='fire'?2.6:.85,scale:p.card.kind==='fire'?.33:.47});return false
   });
   if(this.shield){this.shield.remaining-=dt;this.shield.mesh.position.set(this.position().x,this.ground(),this.position().z);this.shield.mesh.material.uniforms.time.value=this.age;if(this.shield.remaining<=0)this.removeShield()}
   for(const unit of this.units){
    unit.age+=dt;if(unit.phase==='born'&&unit.age>=3.5){unit.phase='idle';unit.phaseAt=this.age}
    if(unit.age>=14&&unit.phase!=='dead'){unit.phase='dead';unit.phaseAt=this.age;this.fx.spawn('stoneDie',new T.Vector3(unit.x,this.ground(),unit.z),{duration:1.6,scale:.55})}
   }
   this.units=this.units.filter(u=>u.age<15.6);this.stoneView?.update(this.units,dt);this.fx.update(dt);this.updateMarker()
  }
  clear(){
   this.casting=null;this.aim=null;this.marker.visible=false;for(const p of this.projectiles)this.removeProjectile(p);this.projectiles=[];
   this.removeShield(false);this.units=[];this.stoneView?.clear();this.fx?.clear();this.onChange()
  }
  dispose(){this.clear();this.fx?.dispose();this.stoneView?.dispose();disposeObject(this.marker)}
 }
 scope.TourMagic=TourMagic;scope.TourMagicMath={limitTarget,summonPoints};
})(window);
