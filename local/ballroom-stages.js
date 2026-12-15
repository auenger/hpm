/* Original, local dance-stage arrangements. The existing exported environment
   and individual archived props are reused; source map placements are not changed. */
(() => {
 const T=THREE;
 const metal=(color,emissive=0)=>new T.MeshStandardMaterial({color,roughness:.66,metalness:.35,emissive,emissiveIntensity:.35});
 function ring(parent,radius,width,y,material){
  const m=new T.Mesh(new T.RingGeometry(radius-width/2,radius+width/2,96),material);m.rotation.x=-Math.PI/2;m.position.y=y;parent.add(m);return m;
 }
 function disk(parent,radius,height,y,material){
  const m=new T.Mesh(new T.CylinderGeometry(radius,radius,height,100),material);m.position.y=y;parent.add(m);return m;
 }
 function addDancePattern(group,radius,y){
  const gold=new T.MeshBasicMaterial({color:0xc9aa65,side:T.DoubleSide,transparent:true,opacity:.78});
  const muted=new T.MeshBasicMaterial({color:0x8796a6,side:T.DoubleSide,transparent:true,opacity:.5});
  ring(group,radius,.43,y,gold);ring(group,radius-2.4,.26,y,gold);ring(group,radius*.72,.16,y,muted);
  const lines=new T.BufferGeometry(),pos=[];
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,b=a+Math.PI/8;const x=Math.cos(a),z=Math.sin(a);
   pos.push(x*radius*.74,y,z*radius*.74,x*radius*.96,y,z*radius*.96);
   pos.push(x*radius*.9,y,z*radius*.9,Math.cos(b)*radius*.75,y,Math.sin(b)*radius*.75);
  }
  lines.setAttribute('position',new T.Float32BufferAttribute(pos,3));group.add(new T.LineSegments(lines,new T.LineBasicMaterial({color:0xd4bd83,transparent:true,opacity:.68})));
 }
 function lantern(group,x,z,y=8,scale=1){
  const stand=new T.Mesh(new T.CylinderGeometry(.45*scale,.7*scale,y,8),metal(0x3a3330));stand.position.set(x,y/2,z);group.add(stand);
  const shell=new T.Mesh(new T.CylinderGeometry(.65*scale,.95*scale,.9*scale,6),metal(0xaf8241));shell.position.set(x,y,z);group.add(shell);
  const glow=new T.Mesh(new T.SphereGeometry(.75*scale,12,8),new T.MeshBasicMaterial({color:0xffd18a}));glow.position.set(x,y+.45*scale,z);group.add(glow);
 }
 function stars(group){
  let seed=13903;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};const data=[];
  for(let i=0;i<950;i++){const a=random()*Math.PI*2,h=.015+random()*.97,r=440;data.push(Math.cos(a)*r*Math.sqrt(1-h*h),h*r,Math.sin(a)*r*Math.sqrt(1-h*h))}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data,3));group.add(new T.Points(g,new T.PointsMaterial({color:0xffedbe,size:2.8,sizeAttenuation:true,transparent:true,opacity:.82})));
 }
 async function courtyard(room){
  const g=new T.Group();g.name='Original moonlit courtyard';
  const floor=await new T.TextureLoader().loadAsync(room.floorTexture);floor.encoding=T.sRGBEncoding;floor.wrapS=floor.wrapT=T.RepeatWrapping;floor.repeat.set(3,3);floor.anisotropy=4;
  const treeMap=await new T.TextureLoader().loadAsync(room.treeTexture);treeMap.encoding=T.sRGBEncoding;treeMap.flipY=false;treeMap.anisotropy=4;
  disk(g,178,2,-3.2,new T.MeshBasicMaterial({color:0x253d37}));disk(g,87,2,-1.38,metal(0x354e59));disk(g,80,0.4,-.23,new T.MeshStandardMaterial({color:0x96a6cd,map:floor,roughness:.9}));
  addDancePattern(g,77,.02);ring(g,48,.18,.025,new T.MeshBasicMaterial({color:0x7d91ae,side:T.DoubleSide}));
  const tile=new T.LineBasicMaterial({color:0x8493a0,transparent:true,opacity:.15});const points=[];
  for(let v=-60;v<=60;v+=10){const edge=Math.sqrt(74*74-v*v);points.push(-edge,.017,v,edge,.017,v,v,.017,-edge,v,.017,edge)}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));g.add(new T.LineSegments(geo,tile));
  stars(g);
  const loader=new T.GLTFLoader();const props=await Promise.all(room.sourceProps.map(path=>loader.loadAsync(path).then(asset=>asset.scene)));
  const [lamp,fence,flowers,treeA,treeB]=props;
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6,x=Math.cos(a)*94,z=Math.sin(a)*94;
   const l=lamp.clone(true);l.scale.setScalar(2.1);l.position.set(x,0,z);g.add(l);
   const light=new T.Mesh(new T.SphereGeometry(.44,12,8),new T.MeshBasicMaterial({color:0xffd88d}));light.position.set(x,12.3,z);g.add(light);
   const f=flowers.clone(true);f.scale.setScalar(1.5);f.position.set(Math.cos(a+.21)*107,3,Math.sin(a+.21)*107);f.rotation.y=-a;g.add(f);
   const railing=fence.clone(true);railing.scale.setScalar(.95);railing.rotation.y=-a-Math.PI/2;railing.position.set(Math.cos(a+.262)*116,0,Math.sin(a+.262)*116);g.add(railing);
  }
  for(let i=0;i<8;i++){const a=i*Math.PI/4+.15;lantern(g,Math.cos(a)*82,Math.sin(a)*82,6,.8)}
  const treeMaterial=new T.MeshBasicMaterial({map:treeMap,color:0x607c8a,side:T.DoubleSide});
  for(let i=0;i<18;i++){const a=i*Math.PI/9,tree=(i%2?treeA:treeB).clone(true);tree.scale.setScalar(i%2?.28:.35);tree.rotation.y=-a*.8;tree.position.set(Math.cos(a)*151,-2,Math.sin(a)*151);tree.traverse(o=>{if(o.isMesh)o.material=treeMaterial});g.add(tree)}
  // A moon, visible across the garden instead of a copied skybox.
  const moon=new T.Mesh(new T.SphereGeometry(12,24,16),new T.MeshBasicMaterial({color:0xeeddb3}));moon.position.set(-88,91,310);g.add(moon);
  return g;
 }
 // New pavilions are designed from independent props (never an original map's
 // position, rotation or scale table). Each has its own safe flat dance floor.
 function plate(group,shape,radius,y,height,material){
  const geom=shape==='square'?new T.BoxGeometry(radius*1.93,height,radius*1.93):new T.CylinderGeometry(radius,radius,height,shape==='octagon'?8:96);
  const mesh=new T.Mesh(geom,material);mesh.position.y=y;group.add(mesh);return mesh;
 }
 function patternedFloor(theme){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');
  const floor=new T.Color(theme.floor),line=new T.Color(theme.edge),accent=new T.Color(theme.accent);
  const css=(c)=>'#'+c.getHexString(),color=(base,amount)=>base.clone().multiplyScalar(amount);
  ctx.fillStyle=css(floor);ctx.fillRect(0,0,512,512);
  const tile=128;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   ctx.fillStyle=css(color(floor,((x+y)%2?1:.94)));ctx.fillRect(x*tile,y*tile,tile,tile);
   ctx.strokeStyle=css(floor.clone().lerp(line,.48));ctx.lineWidth=1;ctx.strokeRect(x*tile+1,y*tile+1,tile-2,tile-2);
   ctx.strokeStyle=css(color(accent,.93));ctx.globalAlpha=.36;ctx.strokeRect(x*tile+7,y*tile+7,tile-14,tile-14);
   ctx.beginPath();ctx.moveTo(x*tile+tile/2,y*tile+4);ctx.lineTo(x*tile+tile-4,y*tile+tile/2);ctx.lineTo(x*tile+tile/2,y*tile+tile-4);ctx.lineTo(x*tile+4,y*tile+tile/2);ctx.closePath();ctx.stroke();ctx.globalAlpha=1;
  }
  const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(4,4);texture.encoding=T.sRGBEncoding;texture.anisotropy=4;return texture;
 }
 function skyDome(group,theme){
  const geo=new T.SphereGeometry(480,48,24),pos=geo.attributes.position,colors=[];
  const zenith=new T.Color(theme.background),horizon=new T.Color(theme.sky==='day'?'#9bb2a5':theme.sky==='sunset'?'#b9756e':theme.sky==='underwater'?'#305c71':'#353d55');
  for(let i=0;i<pos.count;i++){const h=T.MathUtils.clamp(pos.getY(i)/290,0,1);const c=horizon.clone().lerp(zenith,Math.pow(h,.45));colors.push(c.r,c.g,c.b)}
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,toneMapped:false}));mesh.renderOrder=-100;group.add(mesh);
  if(theme.sky==='night')stars(group);
  if(theme.sky==='underwater'){
   const p=[];for(let i=0;i<90;i++){const a=i*2.39996,r=115+(i%7)*12;p.push(Math.cos(a)*r,7+(i*17)%92,Math.sin(a)*r)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));group.add(new T.Points(g,new T.PointsMaterial({color:theme.accent,size:2.1,opacity:.65,transparent:true,depthWrite:false})));
  }else{
   const sun=new T.Mesh(new T.SphereGeometry(theme.sky==='night'?13:17,24,16),new T.MeshBasicMaterial({color:theme.sky==='night'?0xf2d9ac:0xffe1b5,toneMapped:false}));sun.position.set(-85,80,310);group.add(sun);
  }
 }
 function arch(group,x,z,heading,theme,scale){
  const g=new T.Group();g.position.set(x,-1,z);g.rotation.y=heading;g.scale.setScalar(scale);group.add(g);
  const stone=new T.MeshStandardMaterial({color:theme.edge,roughness:.83}),brass=new T.MeshStandardMaterial({color:theme.accent,roughness:.66,metalness:.25});
  for(const xx of [-10.5,10.5]){
   const base=new T.Mesh(new T.CylinderGeometry(2.5,3.1,2,8),brass);base.position.set(xx,1,0);g.add(base);
   const p=new T.Mesh(new T.CylinderGeometry(1.2,1.7,22,10),stone);p.position.set(xx,12,0);g.add(p);
   const cap=new T.Mesh(new T.CylinderGeometry(2.1,1.6,2,8),brass);cap.position.set(xx,23,0);g.add(cap);
  }
  const curve=new T.Mesh(new T.TorusGeometry(10.5,1.15,8,32,Math.PI),stone);curve.position.y=24;g.add(curve);
  const trim=new T.Mesh(new T.TorusGeometry(9.25,.18,6,32,Math.PI),brass);trim.position.y=24;trim.position.z=.9;g.add(trim);
  const top=new T.Mesh(new T.OctahedronGeometry(1.5),brass);top.position.y=34.7;g.add(top);
 }
 // A continuous perimeter promenade, with original low stonework and themed ornaments.
 function promenade(group,room,theme){
  const edge=new T.Color(theme.edge),accent=new T.Color(theme.accent),ground=new T.Color(theme.ground);
  const stone=metal(edge.clone().multiplyScalar(.61)),trim=metal(accent.clone().multiplyScalar(.73));
  const foliage=new T.MeshStandardMaterial({color:ground.clone().multiplyScalar(.69),roughness:1});
  const green=/spring|forest|herbarium|sunset/.test(room.id),indoors=/treasury|tea/.test(room.id);
  const segments=theme.shape==='square'?8:12,r=134;
  ring(group,112,42,-2.30,new T.MeshStandardMaterial({color:edge.clone().multiplyScalar(.48),roughness:1,side:T.DoubleSide}));
  ring(group,90,.62,-2.25,new T.MeshBasicMaterial({color:accent,side:T.DoubleSide,transparent:true,opacity:.65}));
  for(let i=0;i<segments;i++){
   const a=i*Math.PI*2/segments,b=a+Math.PI*2/segments;
   const ax=Math.cos(a)*r,az=Math.sin(a)*r,bx=Math.cos(b)*r,bz=Math.sin(b)*r;
   const length=Math.hypot(bx-ax,bz-az),heading=-Math.atan2(bz-az,bx-ax);
   const section=new T.Group();section.position.set((ax+bx)/2,-2,(az+bz)/2);section.rotation.y=heading;group.add(section);
   const add=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);section.add(m);return m};
   add(new T.BoxGeometry(length,2.6,5),stone,0,1.3,0);
   add(new T.BoxGeometry(length,1.0,6),trim,0,3.05,0);
   for(let j=1;j<7;j++)add(new T.CylinderGeometry(.68,1.05,4.2,8),stone,-length/2+length*j/7,5.5,0);
   add(new T.BoxGeometry(length,1.1,3.5),stone,0,8,0);
   add(new T.BoxGeometry(length,.4,3.8),trim,0,8.65,0);
   // A different silhouette for gardens, galleries, and open festival courts.
   if(indoors){
    add(new T.BoxGeometry(length,25,2.3),stone,0,20,8);
    add(new T.BoxGeometry(length,2.4,5),trim,0,33.5,8);
    for(const dx of [-length*.35,length*.35]){
     add(new T.BoxGeometry(1.8,23,3.5),trim,dx,20,6.8);
     add(new T.BoxGeometry(9,14,.22),new T.MeshBasicMaterial({color:theme.floor}),dx*.55,20,6.65);
    }
   }
   if(green){
    const canopyMat=foliage;
    for(let j=0;j<4;j++){const h=10+((i*7+j*3)%11);add(new T.IcosahedronGeometry(h,1),canopyMat,-length*.4+j*length*.265,5+h*.6,10);}
   }
   if(/winter|candy|lantern|pumpkin|coral|market/.test(room.id)){
    const glow=new T.MeshBasicMaterial({color:theme.accent,transparent:true,opacity:.85});
    const shape=/lantern|market/.test(room.id)?new T.CylinderGeometry(2.4,2.4,4,8):new T.OctahedronGeometry(2.3);
    add(shape,glow,0,11,0);
   }
   arch(group,ax,az,-a+Math.PI*.5,theme,indoors?1.16:green?.94:1.06);
  }
 }
 function diskAt(group,x,z,r,h,y,material){const mesh=disk(group,r,h,y,material);mesh.position.x=x;mesh.position.z=z;return mesh;}
 function labelProp(group,text,x,y,z){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=82;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#17241fee';ctx.fillRect(2,3,508,76);ctx.strokeStyle='#d7bd8a';ctx.lineWidth=3;ctx.strokeRect(6,7,500,68);
  ctx.font='24px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f5e8c7';const name=text.length>31?text.slice(0,29)+'…':text;ctx.fillText(name,256,41,470);
  const texture=new T.CanvasTexture(canvas),sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));sprite.position.set(x,y,z);sprite.scale.set(31,5,1);group.add(sprite);
 }
 async function pavilion(room,exhibit=false){
  const theme=room.theme,g=new T.Group();g.name=exhibit?'Independent scene prop exhibit':'Original dance pavilion';
  g.userData.walkObstacles=[];const radius=exhibit?64:82,shape=theme.shape||'octagon';skyDome(g,theme);
  disk(g,190,2,-3.4,new T.MeshStandardMaterial({color:theme.ground,roughness:1}));
  plate(g,shape,radius+7,-1.65,2.6,new T.MeshStandardMaterial({color:theme.edge,roughness:.75}));
  plate(g,shape,radius,-.16,.32,new T.MeshStandardMaterial({map:patternedFloor(theme),roughness:.82}));
  const gold=new T.MeshBasicMaterial({color:theme.accent,side:T.DoubleSide,transparent:true,opacity:.78});
  ring(g,radius*.82,.45,.025,gold);ring(g,radius*.78,.16,.028,gold);ring(g,radius*.40,.17,.03,gold);
  const pts=[];for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4,c=a+Math.PI/8;pts.push(Math.cos(a)*radius*.37,.038,Math.sin(a)*radius*.37,Math.cos(c)*radius*.11,.038,Math.sin(c)*radius*.11,Math.cos(c)*radius*.11,.038,Math.sin(c)*radius*.11,Math.cos(b)*radius*.37,.038,Math.sin(b)*radius*.37)}
  const lineGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pts,3));g.add(new T.LineSegments(lineGeo,new T.LineBasicMaterial({color:theme.accent,transparent:true,opacity:.8})));
  const loader=new T.GLTFLoader(),results=await Promise.allSettled(room.props.map(prop=>loader.loadAsync(prop.url).then(v=>({prop,object:v.scene}))));
  const assets=results.filter(v=>v.status==='fulfilled').map(v=>v.value);if(!assets.length)throw new Error('未能载入该场景的独立物件');
  const count=exhibit?assets.length:Math.max(8,assets.length*3),dist=exhibit?46:101;
  for(let i=0;i<count;i++){
   const {prop,object}=assets[i%assets.length],item=object.clone(true),angle=exhibit?(count<=4?Math.PI*.68+(i-(count-1)/2)*Math.min(.96,2*Math.PI/count):Math.PI*.68+i*2*Math.PI/count):i*2*Math.PI/count+.16;
   const [w,h,d]=prop.size,limitH=exhibit?23:room.id==='forest-pavilion'?49:32,limitW=exhibit?26:room.id==='forest-pavilion'?43:30,scale=Math.min(limitH/Math.max(.1,h),limitW/Math.max(.1,w,d));
   const x=Math.cos(angle)*dist,z=Math.sin(angle)*dist,baseY=exhibit?1.4:1.3;
   item.scale.setScalar(scale);item.rotation.y=-angle+Math.PI*.5;item.position.set(x,baseY,z);g.add(item);
   if(exhibit){const base=new T.Mesh(new T.CylinderGeometry(10.5,11.5,1.4,8),new T.MeshStandardMaterial({color:theme.edge,roughness:.6}));base.position.set(x,.7,z);g.add(base);g.userData.walkObstacles.push({x,z,radius:12});labelProp(g,prop.source.split('/').pop().replace(/\.mesh$/,''),x,baseY+h*scale+4,z)}
   else {
    const plinthRadius=Math.max(6,Math.min(16,Math.max(w,d)*scale*.52));
    diskAt(g,x,z,plinthRadius,3.6,-.5,metal(new T.Color(theme.edge).multiplyScalar(.65)));
    diskAt(g,x,z,plinthRadius+.3,.55,1.0,metal(new T.Color(theme.accent).multiplyScalar(.72)));
    if(i%2===0)lantern(g,Math.cos(angle+.18)*94,Math.sin(angle+.18)*94,8,1);
   }
  }
  if(!exhibit){
   promenade(g,room,theme);
   // Distant low stone islands give the larger venue visible depth and a clear dance boundary.
   const border=new T.MeshBasicMaterial({color:theme.accent,side:T.DoubleSide,transparent:true,opacity:.36});ring(g,120,.34,-1.9,border);
  }else for(let i=0;i<8;i++){const a=i*Math.PI/4;lantern(g,Math.cos(a)*69,Math.sin(a)*69,8,.75)}
  return g;
 }
 async function load(room){
  if(room.layout==='castle-sky')return (await import('./castle-sky-stage.js')).build(room);
  if(room.layout==='architectural-hall')return LocalArchitecture.build(room);
  if(room.layout==='courtyard-dance')return courtyard(room);
  if(room.layout==='decorated-pavilion'||room.layout==='asset-exhibit')return pavilion(room,room.layout==='asset-exhibit');
  const model=(await new T.GLTFLoader().loadAsync(room.url)).scene;
  if(room.layout==='arena-dance'){
   const decoration=new T.Group();decoration.position.set(0,-.98,2.07);
   addDancePattern(decoration,60,.03);for(const x of [-68,68])for(const z of [-46,46])lantern(decoration,x,z,7,1);
   model.add(decoration);
  }
  return model;
 }
 window.LocalDanceStages={load};
})();
