/* Original architectural environments, independent of archived game level layouts.
   All forms, surfaces and placement coordinates are designed here. */
(() => {
 const T=THREE;
 const TAU=Math.PI*2;
 const HALL_BOUNDS=Object.freeze({minX:-128,maxX:128,minZ:-142,maxZ:142});
 const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
 const material=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.77,...options});
 const unlit=(color,options={})=>new T.MeshBasicMaterial({color,...options});
 function canvasTexture(w,h,draw,repeatX=1,repeatY=1){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(canvas);tex.encoding=T.sRGBEncoding;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(repeatX,repeatY);tex.anisotropy=8;return tex;
 }
 function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
 function stoneTexture(base,grain,repeatX,repeatY,gold=false){
  return canvasTexture(512,512,(c,w,h)=>{
   c.fillStyle=base;c.fillRect(0,0,w,h);const rand=seeded(6283);
   for(let i=0;i<1800;i++){c.globalAlpha=.012+rand()*.05;c.fillStyle=rand()>.5?'#fff4da':'#050913';c.fillRect(rand()*w,rand()*h,2+rand()*9,2+rand()*6)}
   for(let i=0;i<42;i++){let x=rand()*w,y=rand()*h;c.beginPath();c.moveTo(x,y);c.strokeStyle=grain;c.lineWidth=.3+rand()*1.3;c.globalAlpha=.08+rand()*.18;for(let j=0;j<9;j++){x+=8+rand()*30;y+=(rand()-.35)*24;c.lineTo(x,y)}c.stroke()}
   c.globalAlpha=1;c.strokeStyle='#070f18';c.lineWidth=5;c.strokeRect(1,1,w-2,h-2);c.strokeStyle=gold?'#ae905c':'#43515a';c.lineWidth=1.5;c.strokeRect(7,7,w-14,h-14);
  },repeatX,repeatY);
 }
 function glassTexture(){
  return canvasTexture(256,512,(c,w,h)=>{
   c.fillStyle='#091a2e';c.fillRect(0,0,w,h);const r=seeded(40);
   for(let y=0;y<8;y++)for(let x=0;x<4;x++){
    c.fillStyle=['#1a506a','#285d71','#37696f','#7b683e','#205060','#274562'][Math.floor(r()*6)];
    const X=x*64,Y=y*64;c.beginPath();c.moveTo(X+32,Y);c.lineTo(X+64,Y+32);c.lineTo(X+32,Y+64);c.lineTo(X,Y+32);c.closePath();c.fill();c.strokeStyle='#101a27';c.lineWidth=4;c.stroke();
   }
   c.strokeStyle='#bc9b60';c.lineWidth=5;c.beginPath();c.arc(128,190,76,0,TAU);c.stroke();c.beginPath();c.arc(128,190,44,0,TAU);c.stroke();
   c.beginPath();for(let i=0;i<16;i++){const a=i*Math.PI/8-Math.PI/2,rr=i%2?21:64;c.lineTo(128+Math.cos(a)*rr,190+Math.sin(a)*rr)}c.closePath();c.stroke();
  });
 }
 function mesh(parent,geo,mat,x=0,y=0,z=0){const o=new T.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o}
 function box(parent,w,h,d,mat,x,y,z){return mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z)}
 function cylinder(parent,r1,r2,h,mat,x,y,z,n=32){return mesh(parent,new T.CylinderGeometry(r1,r2,h,n),mat,x,y,z)}
 function floorRing(parent,r,w,y,mat,x=0,z=0){const m=mesh(parent,new T.RingGeometry(r-w/2,r+w/2,96),mat,x,y,z);m.rotation.x=-Math.PI/2;return m}
 function tube(parent,points,r,mat,segments=36){return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,r,7,false),mat)}
 function arch(parent,radius,spring,depth,trim,z=0){
  const m=mesh(parent,new T.TorusGeometry(radius,depth,10,44,Math.PI),trim,0,spring,z);return m;
 }
 function wallWindow(parent,x,z,angle,mats,glass){
  const {stone,dark,brass,trim}=mats, g=new T.Group();parent.add(g);g.position.set(x,0,z);g.rotation.y=angle;
  box(g,30,51,2.5,stone,0,30,0);
  box(g,24,39,.75,dark,0,33,1.4);
  const pane=mesh(g,new T.PlaneGeometry(19,32),glass,0,30,1.9);
  // Solid arch frame and masonry, not a detached exhibit.
  for(const xx of [-11.6,11.6]){box(g,2.1,36,2.3,trim,xx,29,2);box(g,.55,35,.6,brass,xx,29,3.3)}
  arch(g,11.7,46,1.4,stone,2.2);arch(g,10.3,46,.38,brass,3.0);
  box(g,28,2.2,3.9,trim,0,11,2);box(g,28,.5,4.1,brass,0,12.2,2);
  box(g,1.0,31,.6,brass,0,30,2.4);box(g,19,.6,.6,brass,0,30,2.4);
  return g;
 }
 function column(parent,x,z,mats,height=58){
  const {stone,trim,brass,dark,light}=mats,g=new T.Group();g.position.set(x,0,z);parent.add(g);
  box(g,13,2,13,dark,0,1,0);box(g,11,1,11,brass,0,2.4,0);
  cylinder(g,4.5,6.1,5,trim,0,5,0,12);
  cylinder(g,3.2,4.1,height-14,stone,0,height/2,0,16);
  for(let i=0;i<12;i++){
   const a=i*TAU/12;const rib=cylinder(g,.24,.34,height-17,trim,Math.cos(a)*3.65,height/2,Math.sin(a)*3.65,6);rib.rotation.z=.008*Math.cos(a);
  }
  cylinder(g,5.3,3.9,4,trim,0,height-6,0,12);box(g,12,2.2,12,dark,0,height-2.2,0);box(g,12.4,.8,12.4,brass,0,height-.65,0);
  for(const sign of [-1,1]){
   box(g,1.4,1.7,2.0,brass,sign*4.4,17,0);
   mesh(g,new T.OctahedronGeometry(1.55),light,sign*5.5,20,0);
   cylinder(g,.95,1.8,.8,brass,sign*5.5,18.6,0,8);
  }
 }
 function cornerMonument(parent,x,z,mats,sign){
  const {stone,dark,trim,brass,light,water}=mats,g=new T.Group();g.position.set(x,0,z);parent.add(g);
  cylinder(g,17,18,1.8,dark,0,.9,0,12);cylinder(g,15.8,16.5,1.6,stone,0,2.6,0,12);
  cylinder(g,14.3,14.3,.22,water,0,3.45,0,64);
  floorRing(g,15.4,1.2,3.52,brass);floorRing(g,11.6,.2,3.6,unlit('#69bec4',{transparent:true,opacity:.65,side:T.DoubleSide}));
  cylinder(g,5.2,6.2,3,trim,0,5,0,8);cylinder(g,2.4,3.7,12,brass,0,12,0,12);
  // An original celestial sculpture: tilted concentric orbits around a crystal.
  for(let i=0;i<3;i++){
   const orb=mesh(g,new T.TorusGeometry(8-i*1.25,.42,10,64),i===1?trim:brass,0,25,0);
   orb.rotation.set(.63+i*.51,sign*.35+i*.86,i*.65);
  }
  mesh(g,new T.OctahedronGeometry(2.9),light,0,25,0);
  for(let i=0;i<8;i++){
   const a=i*TAU/8,r=9,pts=[];for(let j=0;j<9;j++){const t=j/8;pts.push(new T.Vector3(Math.cos(a)*r*(1-t*.7),3.6+Math.sin(Math.PI*t)*7,Math.sin(a)*r*(1-t*.7)))}
   tube(g,pts,.12,unlit('#87cdd2',{transparent:true,opacity:.62}),24);
  }
 }
 function chandelier(parent,x,z,y,mats,r=12){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);const {brass,dark,light}=mats;
  cylinder(g,.4,.4,34,brass,0,27,0,8);cylinder(g,2.2,3.2,1.2,brass,0,10,0,12);
  for(let i=0;i<3;i++){
   const a=mesh(g,new T.TorusGeometry(r-i*2.9,.42,10,56),brass,0,i*2.1,0);a.rotation.x=Math.PI/2;
  }
  for(let i=0;i<16;i++){const a=i*TAU/16,xx=Math.cos(a)*r,zz=Math.sin(a)*r;
   tube(g,[new T.Vector3(0,10,0),new T.Vector3(xx*.55,5,zz*.55),new T.Vector3(xx,0,zz)],.18,brass,18);
   cylinder(g,.58,1.1,.65,dark,xx,.15,zz,8);mesh(g,new T.SphereGeometry(.68,12,10),light,xx,1.15,zz);
  }
 }
 function medallion(parent,mats){
  const {brass,dark}=mats;
  const tile=canvasTexture(1024,1024,(c,w,h)=>{
   const mid=w/2,r=mid-8;c.fillStyle='#182d37';c.fillRect(0,0,w,h);
   const grad=c.createRadialGradient(mid,mid,20,mid,mid,r);grad.addColorStop(0,'#35515b');grad.addColorStop(.62,'#172e3a');grad.addColorStop(1,'#203b44');c.fillStyle=grad;c.fillRect(0,0,w,h);
   const ring=(rr,width,col)=>{c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.arc(mid,mid,rr,0,TAU);c.stroke()};
   for(const rr of [r-5,r-18,r-51,r*.62,r*.29])ring(rr,rr===r-5?6:2,'#ac8a50');
   c.strokeStyle='#90754a';c.lineWidth=3;c.beginPath();
   for(let i=0;i<32;i++){const a=i*TAU/32-Math.PI/2,rad=i%2?r*.37:r*.88;c.lineTo(mid+rad*Math.cos(a),mid+rad*Math.sin(a))}c.closePath();c.stroke();
   for(let i=0;i<24;i++){const a=i*TAU/24;c.save();c.translate(mid+Math.cos(a)*(r-35),mid+Math.sin(a)*(r-35));c.rotate(a);c.fillStyle='#cbad71';c.fillRect(-5,-1.5,10,3);c.restore()}
   c.globalAlpha=.48;for(let i=0;i<96;i++){const a=i*TAU/96,rr=r*.92;c.fillStyle='#e2c891';c.beginPath();c.arc(mid+rr*Math.cos(a),mid+rr*Math.sin(a),1.5,0,TAU);c.fill()}
  });
  const m=mesh(parent,new T.CircleGeometry(63,128),material(0xffffff,{map:tile}),0,.035,0);m.rotation.x=-Math.PI/2;
  floorRing(parent,63.5,1.1,.04,brass);floorRing(parent,66,1.0,.04,dark);floorRing(parent,67.3,.32,.04,brass);
 }
 // This is a static room. Batch by material so decorative architecture costs
 // a handful of draw calls instead of hundreds of separate meshes.
 function batch(root){
  root.updateMatrixWorld(true);const batches=new Map();
  root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material).push(g);o.geometry.dispose()});
  root.clear();
  for(const [mat,geometries] of batches){
   const count=geometries.reduce((sum,g)=>sum+g.attributes.position.count,0),pos=new Float32Array(count*3),norm=new Float32Array(count*3),uv=new Float32Array(count*2);
   let offset=0;for(const g of geometries){const n=g.attributes.position.count;pos.set(g.attributes.position.array,offset*3);if(g.attributes.normal)norm.set(g.attributes.normal.array,offset*3);if(g.attributes.uv)uv.set(g.attributes.uv.array,offset*2);offset+=n;g.dispose()}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(norm,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.computeBoundingSphere();root.add(new T.Mesh(geo,mat));
  }
  return root;
 }
 function build(){
  const root=new T.Group();root.name='Celestial Assembly | Original architectural hall';
  root.userData.walkBounds={...HALL_BOUNDS};root.userData.walkObstacles=[];
  root.userData.cameraBounds={minX:-134,maxX:134,minY:2,maxY:133,minZ:-148,maxZ:148};
  const dark=material('#101920'),stone=material('#1d3037'),trim=material('#2c4149'),brass=material('#8e622f',{metalness:.42,roughness:.43}),light=unlit('#ffe3ab'),water=material('#246578',{metalness:.47,roughness:.27,emissive:'#0a2630',emissiveIntensity:.45});
  const mats={dark,stone,trim,brass,light,water};
  const floor=material(0xffffff,{map:stoneTexture('#263a41','#688089',20,22,true)});
  const contactMap=canvasTexture(128,128,(c,w,h)=>{const grad=c.createRadialGradient(w/2,h/2,5,w/2,h/2,w/2);grad.addColorStop(0,'rgba(0,0,0,.7)');grad.addColorStop(.4,'rgba(0,0,0,.36)');grad.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=grad;c.fillRect(0,0,w,h)});
  const ao=unlit(0xffffff,{map:contactMap,transparent:true,depthWrite:false,opacity:.64});
  function groundShadow(x,z,w,d=w){const p=mesh(root,new T.PlaneGeometry(w,d),ao,x,.018,z);p.rotation.x=-Math.PI/2;}
  const wall=material(0xffffff,{map:stoneTexture('#20313d','#688089',12,6),roughness:.9});
  const glass=unlit('#ffffff',{map:glassTexture(),side:T.DoubleSide});
  box(root,284,2,304,floor,0,-1,0);
  // Full masonry envelope with layered cornices and an arcade around the dance floor.
  for(const sign of [-1,1]){
   const x=sign*140,z=sign*150;
   box(root,4,81,304,wall,x,40.5,0);box(root,284,81,4,wall,0,40.5,z);
   for(const y of [3,8,57,61,80]){
    const mat=y===61||y===8?brass:trim;box(root,5,1.4,304,mat,sign*137.7,y,0);box(root,280,1.4,5,mat,0,y,sign*147.7);
   }
   // Low galleries in the side aisles, with deep wall recesses and their own columns.
   box(root,30,3,292,stone,sign*122,55.5,0);box(root,1.1,1.1,292,brass,sign*107,64.5,0);
   for(let i=0;i<33;i++)box(root,.95,6,.95,trim,sign*107,61,-140+i*8.75);
   for(const zz of [-115,-69,-23,23,69,115])wallWindow(root,sign*137,zz,-sign*Math.PI/2,mats,glass);
   for(const xx of [-101,-51,0,51,101])wallWindow(root,xx,sign*147,sign===1?Math.PI:0,mats,glass);
   for(const zz of [-109,-54,0,54,109]){
    column(root,sign*97,zz,mats,58);groundShadow(sign*97,zz,29);root.userData.walkObstacles.push({x:sign*97,z:zz,radius:10.5,cameraRadius:8,height:58});
   }
   for(const zz of [-81.5,-27,27,81.5]){
    const bay=new T.Group();bay.position.set(sign*97,0,zz);bay.rotation.y=Math.PI/2;root.add(bay);
    arch(bay,27.1,27,2.1,stone);arch(bay,25.2,27,.52,brass,1.85);
    box(bay,55,2.1,6,trim,0,55.8,0);box(bay,55,.45,6.2,brass,0,57.1,0);
   }
   // Inlaid aisle edges and walking passage.
   for(const xx of [sign*78,sign*116])box(root,.44,.05,288,brass,xx,.027,0);
   for(const zz of [-130,130])box(root,272,.05,.47,brass,0,.027,zz);
   cornerMonument(root,sign*57,108,mats,sign);groundShadow(sign*57,108,49);root.userData.walkObstacles.push({x:sign*57,z:108,radius:20.5,cameraRadius:18.5,height:36});
  }
  // A long ribbed vault, high enough to keep camera tracks inside the hall.
  for(const z of [-145,-109,-73,-36,0,36,73,109,145]){
   const pts=[];for(let i=0;i<=24;i++){const a=i*Math.PI/24;pts.push(new T.Vector3(Math.cos(a)*138,80+Math.sin(a)*65,z))}
   tube(root,pts,1.85,trim,64);const inner=pts.map(p=>new T.Vector3(p.x*.989,p.y-1.2,p.z));tube(root,inner,.48,brass,64);
  }
  const vaultGeom=new T.BufferGeometry(),vertices=[],indices=[];
  for(let i=0;i<=40;i++){const a=i*Math.PI/40;for(const z of [-152,152])vertices.push(Math.cos(a)*139,81+Math.sin(a)*65,z)}
  for(let i=0;i<40;i++){const o=i*2;indices.push(o,o+1,o+2,o+1,o+3,o+2)}
  vaultGeom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));vaultGeom.setIndex(indices);vaultGeom.computeVertexNormals();
  mesh(root,vaultGeom,material('#172c3b',{side:T.DoubleSide,roughness:1}));
  // Close the vaulted hall at both ends, with a large original rose window.
  for(const sign of [-1,1]){
   const shape=new T.Shape();shape.moveTo(-139,81);shape.lineTo(139,81);
   for(let i=0;i<=36;i++){const a=i*Math.PI/36;shape.lineTo(Math.cos(a)*139,81+Math.sin(a)*65)}shape.closePath();
   const end=mesh(root,new T.ShapeGeometry(shape),material('#182b39',{side:T.DoubleSide}),0,0,sign*149);
   const rose=new T.Group();rose.position.set(0,111,sign*147.5);rose.rotation.y=sign===1?Math.PI:0;root.add(rose);
   mesh(rose,new T.CircleGeometry(19,64),glass,0,0,0);mesh(rose,new T.TorusGeometry(19.4,1.1,10,64),stone,0,0,.3);mesh(rose,new T.TorusGeometry(18.1,.38,8,64),brass,0,0,.6);
   for(let i=0;i<12;i++){const a=i*TAU/12,q=box(rose,.48,18,.36,brass,Math.cos(a)*9,Math.sin(a)*9,.7);q.rotation.z=a-Math.PI/2}
  }
  for(const xx of [-94,-47,0,47,94]){const y=81+Math.sqrt(1-(xx/139)**2)*65;box(root,.7,.85,296,brass,xx,y-1,0)}
  for(const zz of [-86,0,86])chandelier(root,0,zz,72,mats,zz===0?16:11);
  // A raised north wall clock with an original astronomical motif.
  const seal=new T.Group();seal.position.set(0,70,145);seal.rotation.y=Math.PI;root.add(seal);
  cylinder(seal,12,12,1.3,dark,0,0,0,64).rotation.x=Math.PI/2;
  mesh(seal,new T.TorusGeometry(11,.55,10,64),brass,0,0,1);mesh(seal,new T.TorusGeometry(8,.18,8,64),brass,0,0,1);
  for(let i=0;i<12;i++){const a=i*TAU/12;const node=box(seal,1.6,.34,.35,brass,Math.cos(a)*9.5,Math.sin(a)*9.5,1.2);node.rotation.z=a}
  box(seal,.5,7,.45,brass,0,2.4,1.3).rotation.z=-.65;box(seal,.4,5,.45,brass,1.4,0,1.4).rotation.z=Math.PI/3;
  medallion(root,mats);
  root.userData.originalArchitecture=true;
  return batch(root);
 }
 // Ground-plane collision is independent from the render mesh, so navigation remains deterministic.
 function constrainWalk(v,bounds,obstacles,origin){
  let x=v.x-origin.x,z=v.z-origin.z;
  x=limit(x,bounds.minX,bounds.maxX);z=limit(z,bounds.minZ,bounds.maxZ);
  for(const p of obstacles){const dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz);if(len<p.radius){x=p.x+(len>.001?dx/len:1)*p.radius;z=p.z+(len>.001?dz/len:0)*p.radius}}
  v.x=origin.x+limit(x,bounds.minX,bounds.maxX);v.z=origin.z+limit(z,bounds.minZ,bounds.maxZ);v.y=origin.y;return v;
 }
 function constrainCamera(v,bounds,target=null,obstacles=[]){
  if(!bounds)return v;
  const clampPoint=p=>{p.x=limit(p.x,bounds.minX,bounds.maxX);p.y=limit(p.y,bounds.minY,bounds.maxY);p.z=limit(p.z,bounds.minZ,bounds.maxZ);return p};
  clampPoint(v);if(!target)return v;
  // Find the first obstruction between camera and wizard; near narrow side
  // aisles use a clear alternate orbit rather than zooming into the costume.
  function stopAt(p){
   const dx=p.x-target.x,dy=p.y-target.y,dz=p.z-target.z,a=dx*dx+dz*dz;if(a<.001)return 1;let stop=1;
   for(const o of obstacles){
    const x=target.x-o.x,z=target.z-o.z,r=o.cameraRadius||o.radius,b=2*(x*dx+z*dz),c=x*x+z*z-r*r,disc=b*b-4*a*c;
    if(disc<0)continue;const entry=(-b-Math.sqrt(disc))/(2*a),exit=(-b+Math.sqrt(disc))/(2*a);
    if(exit<0||entry>stop)continue;const t=Math.max(0,entry);
    if(target.y+dy*t>(o.height||60))continue;
    stop=Math.min(stop,Math.max(.05,t-1.2/Math.sqrt(a)));
   }
   return stop;
  }
  const stop=stopAt(v);if(stop>=1)return v;
  const distance=Math.hypot(v.x-target.x,v.y-target.y,v.z-target.z);
  if(distance*stop<26&&distance>18){
   const heading=Math.atan2(v.z-target.z,v.x-target.x),range=Math.min(44,Math.max(33,Math.hypot(v.x-target.x,v.z-target.z)));
   for(const turn of [1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const a=heading+turn*Math.PI/6,candidate=clampPoint(new T.Vector3(target.x+Math.cos(a)*range,target.y+Math.max(12,Math.min(20,v.y-target.y)),target.z+Math.sin(a)*range));
    if(candidate.distanceTo(target)>=28&&stopAt(candidate)>=.999){v.copy(candidate);return v}
   }
  }
  v.lerp(target,1-stop);return v
 }
 window.LocalArchitecture={build,batch,constrainWalk,constrainCamera,bounds:HALL_BOUNDS};
})();
