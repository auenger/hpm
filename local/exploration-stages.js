/* Original explorable locations. Geometry/placement here is authored for the web
   world and does not import or reproduce a source game map. Existing independent
   local props may be placed as additional decoration. */
(() => {
 const T=THREE,TAU=Math.PI*2,PERSON=2.0;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const mat=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.88,...options});
 const basic=(color,options={})=>new T.MeshBasicMaterial({color,...options});
 function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
 function texture(w,h,draw,repeatX=1,repeatY=1){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h);
  const t=new T.CanvasTexture(canvas);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeatX,repeatY);t.anisotropy=8;return t;
 }
 function pattern(kind,base,accent,repeatX=1,repeatY=1){
  return texture(512,512,(c,w,h)=>{
   const r=rng(761),color=new T.Color(base);c.fillStyle=base;c.fillRect(0,0,w,h);
   if(kind==='cobble'||kind==='brick'||kind==='roof'){
    const bw=kind==='brick'?128:kind==='roof'?64:85.333,bh=kind==='brick'?64:kind==='roof'?42.667:74;
    for(let y=-1;y<Math.ceil(h/bh)+1;y++)for(let x=-1;x<Math.ceil(w/bw)+1;x++){
     const xx=x*bw+(y%2?bw/2:0),yy=y*bh,pad=kind==='roof'?2:3,col=color.clone().multiplyScalar(.76+r()*.46);
     c.fillStyle='#'+col.getHexString();c.strokeStyle=accent;c.lineWidth=2;
     c.beginPath();const rx=xx+pad,ry=yy+pad,ww=bw-pad*2,hh=bh-pad*2,rad=kind==='cobble'?12:2;
     c.moveTo(rx+rad,ry);c.lineTo(rx+ww-rad,ry);c.quadraticCurveTo(rx+ww,ry,rx+ww,ry+rad);c.lineTo(rx+ww,ry+hh-rad);c.quadraticCurveTo(rx+ww,ry+hh,rx+ww-rad,ry+hh);c.lineTo(rx+rad,ry+hh);c.quadraticCurveTo(rx,ry+hh,rx,ry+hh-rad);c.lineTo(rx,ry+rad);c.quadraticCurveTo(rx,ry,rx+rad,ry);c.closePath();c.fill();c.stroke();
    }
   }else if(kind==='wood'){
    for(let x=0;x<8;x++){c.fillStyle='#'+color.clone().multiplyScalar(.8+r()*.4).getHexString();c.fillRect(x*64,0,63,h);c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(x*64,0,64,h)}
   }else if(kind==='marble'){
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){c.fillStyle='#'+color.clone().multiplyScalar(.8+r()*.3).getHexString();c.fillRect(x*128,y*128,127,127);c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(x*128+2,y*128+2,124,124)}
   }
   for(let i=0;i<2400;i++){c.globalAlpha=.035+r()*.055;c.fillStyle=r()>.4?'#fff4d9':'#151412';c.fillRect(r()*w,r()*h,2+r()*6,2+r()*5)}
   c.globalAlpha=1;
  },repeatX,repeatY);
 }
 function signTexture(title,bg='#392b21',fg='#f6d59a'){
  return texture(512,128,(c,w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle='#a78c5b';c.lineWidth=7;c.strokeRect(8,8,w-16,h-16);c.strokeStyle='#d1b67e';c.lineWidth=2;c.strokeRect(18,18,w-36,h-36);c.font='bold 48px Georgia, serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;c.fillText(title,w/2,h/2,w-50)});
 }
 function makeWorld(room){
  const root=new T.Group();root.name='Original exploration world: '+room.id;
  const data={originalWorld:true,walkBounds:{...room.bounds},walkRects:[],walkObstacles:[],cameraCanopies:[],indoorRegions:[],cameraBounds:{minX:room.bounds.minX-3,maxX:room.bounds.maxX+3,minZ:room.bounds.minZ-(room.theme==='bank'?0:3),maxZ:room.bounds.maxZ+(room.theme==='bank'?0:3),minY:3,maxY:room.theme==='bank'?53:90},places:room.places};
  root.userData=data;return {root,data};
 }
 function mesh(parent,geo,m,x=0,y=0,z=0){const o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o}
 function box(parent,w,h,d,m,x,y,z){return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
 function cyl(parent,r1,r2,h,m,x,y,z,n=16){return mesh(parent,new T.CylinderGeometry(r1,r2,h,n),m,x,y,z)}
 function plane(parent,w,d,m,x,y,z){const o=mesh(parent,new T.PlaneGeometry(w,d),m,x,y,z);o.rotation.x=-Math.PI/2;return o}
 function ring(parent,r,width,m,x,y,z){const o=mesh(parent,new T.RingGeometry(r-width/2,r+width/2,64),m,x,y,z);o.rotation.x=-Math.PI/2;return o}
 function rect(data,x,z,w,d,height=60){data.walkRects.push({x,z,w,d,height})}
 function circle(data,x,z,r,height=20){data.walkObstacles.push({x,z,radius:r,height,cameraRadius:r})}
 function transformedRect(data,group,x,z,w,d,height){
  const a=group.rotation.y,c=Math.cos(a),s=Math.sin(a);
  rect(data,group.position.x+x*c+z*s,group.position.z-x*s+z*c,Math.abs(w*c)+Math.abs(d*s),Math.abs(w*s)+Math.abs(d*c),height);
 }
 function localWall(g,data,w,h,d,m,x,z){box(g,w,h,d,m,x,h/2,z);transformedRect(data,g,x,z,w,d,h)}
 function sidePanel(g,width,height,m,x,y,z){box(g,width,height,.7,m,x,y,z)}
 function lamp(parent,x,z,scale,mats){
  const h=10*scale;const {wood,gold,glow}=mats;
  cyl(parent,.34*scale,.76*scale,h,wood,x,h/2,z,8);cyl(parent,1.3*scale,1.6*scale,.65*scale,gold,x,h-.2,z,6);
  box(parent,1.8*scale,2.5*scale,1.8*scale,glow,x,h+1.2*scale,z);
  cyl(parent,0,1.7*scale,1.5*scale,wood,x,h+3*scale,z,6);
 }
 function potPlant(parent,x,z,mats,scale=1){
  cyl(parent,1.5*scale,1.1*scale,1.6*scale,mats.pot,x,.8*scale,z,9);
  for(let i=0;i<5;i++){
   const a=i*TAU/5;const o=mesh(parent,new T.IcosahedronGeometry(1.35*scale,1),i%2?mats.leaf:mats.leaf2,x+Math.cos(a)*.9*scale,2.75*scale+(i%2)*.6*scale,z+Math.sin(a)*.9*scale);o.scale.set(1.1,1.5,.9);
  }
 }
 function tree(parent,data,x,z,h,mats,seed=1,collision=true){
  const r=rng(seed),trunkH=h*.5;cyl(parent,h*.025,h*.045,trunkH,mats.wood,x,trunkH/2,z,8);
  for(let i=0;i<7;i++){const a=i*TAU/7,rr=i===0?0:h*.15;const canopy=mesh(parent,new T.IcosahedronGeometry(h*(.21+r()*.05),1),i%2?mats.leaf:mats.leaf2,x+Math.cos(a)*rr,h*.7+r()*h*.1,z+Math.sin(a)*rr);canopy.scale.y=1.15}
  if(collision){circle(data,x,z,h*.065,h*.55);data.cameraCanopies.push({x,z,radius:h*.30,minY:h*.47,maxY:h*1.05})}
 }
 function bench(g,data,x,z,angle,mats){
  const o=new T.Group();o.position.set(x,0,z);o.rotation.y=angle;g.add(o);
  for(const xx of [-3.6,3.6])box(o,.9,2.5,2.2,mats.wood,xx,1.25,0);
  box(o,9,0.6,2.7,mats.wood,0,2.6,0);box(o,9,2.1,.45,mats.wood,0,4.3,-1.1);
  transformedRect(data,o,0,0,9,3,5);
 }
 function floorShadow(parent,x,z,diam,shadow){plane(parent,diam,diam,shadow,x,.035,z)}
 function shadowMat(){return basic(0xffffff,{map:texture(128,128,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,.6)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,w,h)}),transparent:true,depthWrite:false,opacity:.6})}
 function makeBuilding(world,config,mats){
  const {root,data}=world,{x,z,w,d,h,angle=0,roof,title,wall,enter=false}=config,g=new T.Group();g.position.set(x,0,z);g.rotation.y=angle;root.add(g);g.name=title;
  const timber=mats.wood,stone=mats.stone,glass=mats.glass,doorW=13,front=d/2,back=-d/2,roofH=w*.27;
  box(g,w+1,.5,d+1,stone,0,-.25,0);
  if(enter){
   // Shell has an actual open doorway; accessible interior uses the same ground plane.
   localWall(g,data,1.5,h,d,wall,-w/2,0);localWall(g,data,1.5,h,d,wall,w/2,0);localWall(g,data,w,h,1.5,wall,0,back);
   for(const s of [-1,1])localWall(g,data,(w-doorW)/2,h,1.5,wall,s*(doorW+(w-doorW)/2)/2,front);
   box(g,doorW,h-19,1.5,wall,0,(h+19)/2,front);
   plane(g,w-2,d-2,mats.interior,0,.05,0);
   data.indoorRegions.push({title,x,z,w:Math.abs(w*Math.cos(angle))+Math.abs(d*Math.sin(angle))-1,d:Math.abs(w*Math.sin(angle))+Math.abs(d*Math.cos(angle))-1,height:h});
   // Original built-in book cabinets and counter leave a clear circulation aisle.
   for(const s of [-1,1]){
    const xx=s*(w/2-4),length=d*.56;
    box(g,.85,12,length,timber,xx+s*2.1,6,-d*.08);transformedRect(data,g,xx,-d*.08,5,length,12);
    for(const edge of [-1,1])box(g,5.5,12,.75,timber,xx,6,-d*.08+edge*length/2);
    for(let j=0;j<5;j++){
     box(g,5.5,.46,length,timber,xx,1+j*2.65,-d*.08);
     box(g,.55,.28,length,mats.gold,xx-s*2.65,1+j*2.65,-d*.08);
     if(j<4)for(let k=0;k<10;k++){const tall=1.4+((k+j)%3)*.35;box(g,2.1,tall,1.15,mats.book[(j+k)%3],xx-s*.6,1.25+j*2.65+tall/2,-d*.08-length*.43+k*length*.085)}
    }
   }
   box(g,18,5.2,5.6,timber,0,2.6,back+6);box(g,18.5,.7,6.1,mats.gold,0,5.55,back+6);transformedRect(data,g,0,back+6,18.5,6,6);
   cyl(g,.6,1.2,3.0,mats.gold,-4,7,back+6,8);mesh(g,new T.SphereGeometry(1.1,12,8),mats.glow,-4,9,back+6);
  }else{
   box(g,w,h,d,wall,0,h/2,0);transformedRect(data,g,0,0,w,d,h+roofH);
   box(g,11,17,1.1,timber,0,8.5,front+.4);
   box(g,.55,16,.55,mats.gold,4.2,9,front+1.2);
  }
  // Framed shopfront, roof, bay windows, and timberwork, independent of any source map.
  for(const xx of [-w/2+1.0,w/2-1.0])box(g,1.7,h,2.2,timber,xx,h/2,front+.5);
  for(const yy of [1.2,19,h-2.5])box(g,w+1,1.2,2.2,timber,0,yy,front+.6);
  for(const s of [-1,1])for(const yy of [10,h-9]){
   const xx=s*(w*.31),wy=yy===10?12:9,wx=w*.23;
   box(g,wx+1.8,wy+1.9,1.4,timber,xx,yy,front+1.0);
   box(g,wx,wy,.6,glass,xx,yy,front+1.9);
   box(g,wx+2.5,.8,2.5,stone,xx,yy-wy/2-1,front+1.5);
   box(g,.65,wy,.75,timber,xx,yy,front+2.25);box(g,wx,.65,.75,timber,xx,yy,front+2.25);
  }
  for(const s of [-1,1]){
   box(g,1.4,19,2.1,timber,s*doorW/2,9.5,front+.5);
   const beam=box(g,1.15,Math.hypot(w*.20,7),1.15,timber,s*w*.2,h-4.5,front+.7);beam.rotation.z=s*.72;
  }
  box(g,doorW+2.4,1.5,2.3,timber,0,19,front+.6);
  const board=basic(0xffffff,{map:signTexture(title,mats.signBg)});const sign=mesh(g,new T.PlaneGeometry(w*.60,5.4),board,0,22.9,front+2.1);
  if(config.awning){
   const aw=box(g,w*.86,0.8,6.4,mats.awning,0,19.2,front+3.1);aw.rotation.x=-.12;
   for(let i=0;i<7;i++)box(g,w*.86/7-.08,1.3,.6,i%2?mats.awning:mats.gold,-w*.43+(i+.5)*w*.86/7,18.4,front+6);
  }
  const slope=Math.atan2(roofH,w/2),len=Math.hypot(w/2+2,roofH+1);
  for(const s of [-1,1]){const o=box(g,len,1.3,d+5,roof,s*w/4,h+roofH/2,0);o.rotation.z=-s*slope}
  const triangle=new T.Shape();triangle.moveTo(-w/2,h);triangle.lineTo(w/2,h);triangle.lineTo(0,h+roofH);triangle.closePath();
  for(const zz of [front,back])mesh(g,new T.ShapeGeometry(triangle),mat(0x536059,{side:T.DoubleSide}),0,0,zz);
  box(g,.9,roofH*.63,1.0,timber,0,h+roofH*.33,front+.3);
  for(const s of [-1,1]){
   const beam=box(g,1.2,Math.hypot(w/2,roofH),1.6,timber,s*w/4,h+roofH/2,front+.25);beam.rotation.z=s*(Math.PI/2-slope);
   box(g,1.0,.9,d+5.5,timber,s*(w/2+.9),h+.1,0);
  }
  box(g,1.0,1.0,d+6,timber,0,h+roofH+.1,0);
  box(g,4.6,11,4.7,mats.stone,w*.27,h+roofH*.63,back*.43);box(g,5.8,.9,5.8,timber,w*.27,h+roofH*.63+5.3,back*.43);
  // Side windows and masonry trim add depth when walking around the building.
  for(const side of [-1,1])for(const zz of [-d*.25,d*.25]){
   box(g,1.2,9,8,timber,side*(w/2+.82),h*.57,zz);box(g,.45,7.9,6.9,glass,side*(w/2+1.5),h*.57,zz);
   box(g,1.5,.6,8.3,stone,side*(w/2+1.45),h*.57-4.4,zz);
  }
  return g;
 }
 function streetMats(village=false){
  return {
   stone:mat('#494034',{map:pattern('brick',village?'#a19a85':'#85847e','#645f55',3,3)}),
   wood:mat('#443025',{map:pattern('wood','#694433','#38261e',3,2)}),
   gold:mat('#9c7540',{metalness:.24}),glass:basic('#ffffff',{map:texture(256,256,(c,w,h)=>{c.fillStyle='#302b2b';c.fillRect(0,0,w,h);const gg=c.createLinearGradient(0,0,w,h);gg.addColorStop(0,'#e8bd69');gg.addColorStop(.38,'#b18c4f');gg.addColorStop(.7,'#665b4a');gg.addColorStop(1,'#304957');c.fillStyle=gg;c.fillRect(8,8,w-16,h-16);c.strokeStyle='#483b2b';c.lineWidth=7;for(const s of [w/3,w*2/3]){c.beginPath();c.moveTo(s,0);c.lineTo(s,h);c.stroke()}})}),
   glow:basic('#ffe1a2'),interior:mat(0xffffff,{map:pattern('wood','#71523d','#402e27',5,5)}),
   roof:[mat('#7b473b',{map:pattern('roof','#6d4137','#392c2a',5,3)}),mat('#394c49',{map:pattern('roof','#3f5559','#25343b',5,3)}),mat('#62503e',{map:pattern('roof','#725b40','#473629',5,3)})],
   plaster:[mat('#bba788',{map:pattern('brick','#c7ae87','#ab9678',4,4)}),mat('#786c57',{map:pattern('brick','#b4a887','#918063',4,4)}),mat('#6e8079',{map:pattern('brick','#82918a','#697872',4,4)}),mat('#9b6850',{map:pattern('brick','#ac7a63','#825240',4,4)})],
   awning:mat('#973f31'),book:[mat('#5b3c34'),mat('#4b625a'),mat('#b19763')],leaf:mat('#214b2d'),leaf2:mat('#405c30'),pot:mat('#8e5137'),signBg:village?'#4a392b':'#303b39'
  }
 }
 function street(room){
  const world=makeWorld(room),{root,data}=world,m=streetMats(false),rand=rng(7811),shadow=shadowMat();
  const ground=mat(0xffffff,{map:pattern('cobble','#756e65','#4d4b47',22,32)});
  const road=mat(0xffffff,{map:pattern('cobble','#686970','#434950',5,28)});
  const sidewalk=mat(0xffffff,{map:pattern('brick','#979189','#736a61',6,24)});
  plane(root,360,420,ground,0,-.03,0);plane(root,59,350,road,0,0,0);
  for(const s of [-1,1]){plane(root,19,345,sidewalk,s*38,.007,0);box(root,.75,.35,346,m.stone,s*29.7,.18,0)}
  plane(root,115,62,ground,0,.012,0);
  const sites=[[-109,'SILVERLEAF','STAR & CUP'],[-59,'THE WEAVER','NIGHT POST'],[44,'COPPER QUILL','MOONGLASS'],[103,'MOONDEW','WIND & WAX']];
  for(const s of [-1,1])for(let i=0;i<sites.length;i++){
   const zz=sites[i][0],title=sites[i][s===-1?1:2],w=46-(i%2)*3,d=48+(i%2)*6,h=31+(i%3)*5;
   const enter=i===0||(s===-1&&i===3);
   makeBuilding(world,{x:s*(37+d/2),z:zz,w,d,h,angle:-s*Math.PI/2,wall:m.plaster[(i+(s===1?1:0))%4],roof:m.roof[(i+(s===1?2:0))%3],title,enter,awning:i%2===0},m);
   circle(data,s*28,zz+20,1.6,12);
  }
  // Market plaza, a real open intersection and separated seating.
  const water=mat('#3b8993',{metalness:.18,roughness:.38,emissive:'#16414a',emissiveIntensity:.3});
  floorShadow(root,0,0,30,shadow);cyl(root,11,12,1.4,m.stone,0,.7,0,12);cyl(root,10,10,.25,water,0,1.50,0,48);ring(root,10.6,.85,m.gold,0,1.7,0);
  cyl(root,1.4,3.3,7,m.gold,0,5,0,12);cyl(root,3.3,2.0,1.2,m.stone,0,8.8,0,12);mesh(root,new T.OctahedronGeometry(1.5),m.glow,0,10.7,0);circle(data,0,0,12,12);
  bench(root,data,-23,17,0,m);bench(root,data,23,17,Math.PI,m);
  for(const s of [-1,1]){
   const x=s*54,z=5;
   box(root,21,3.7,10,m.wood,x,1.85,z);rect(data,x,z,21,10,4);
   for(const dx of [-9,9])for(const dz of [-4,4])box(root,.7,12,.7,m.wood,x+dx,6,z+dz);
   box(root,23,.7,12,m.awning,x,12,z);for(let i=-2;i<=2;i++)box(root,2.5,1.8,2.8,m.book[(i+5)%3],x+i*3,4.9,z);
  }
  // Suspended pennants and glowing lanterns establish the market's own skyline.
  for(const zz of [-82,30,80]){
   for(let i=0;i<11;i++){
    const xx=-31+i*6.2,yy=27-Math.cos((i-5)*Math.PI/11)*3;
    const o=box(root,6.4,.3,.3,m.wood,xx,yy,zz);o.rotation.z=(i-5)*.035;
    cyl(root,.7,.9,1.7,m.gold,xx,yy-1,zz,6);mesh(root,new T.SphereGeometry(.75,10,8),m.glow,xx,yy-2.0,zz);
    if(i%2===0){const flag=box(root,2.7,3.4,.18,i%4?m.gold:m.awning,xx+2,yy-2.2,zz);flag.rotation.z=.12*Math.sin(i)}
   }
  }
  // North gate marks the road out of town instead of a bare map edge.
  for(const s of [-1,1]){
   box(root,7,29,7,m.stone,s*28,14.5,163);box(root,9,1.6,9,m.wood,s*28,28.7,163);circle(data,s*28,163,4.8,30);
   mesh(root,new T.SphereGeometry(1.5,14,10),m.glow,s*28,31,163)
  }
  mesh(root,new T.TorusGeometry(28,1.7,10,44,Math.PI),m.stone,0,28,163);
  mesh(root,new T.TorusGeometry(26.1,.45,8,44,Math.PI),m.gold,0,28,161.9);
  // Distant roof silhouettes close the streetscape without blocking exploration.
  for(const s of [-1,1])for(let i=0;i<7;i++){
   const x=s*(135+rand()*14),z=-166+i*55,h=23+rand()*22;box(root,43,h,48,m.plaster[i%4],x,h/2,z);
   const roof=box(root,51,3,53,m.roof[i%3],x,h+1,z);roof.rotation.z=(i%2?.13:-.13)
  }
  return world;
 }
 function path(parent,points,width,material){
  for(let i=1;i<points.length;i++){const [ax,az]=points[i-1],[bx,bz]=points[i],len=Math.hypot(bx-ax,bz-az),p=plane(parent,width,len+width*.45,material,(ax+bx)/2,.016,(az+bz)/2);p.rotation.z=-Math.atan2(bx-ax,bz-az)}
 }
 function village(room){
  const world=makeWorld(room),{root,data}=world,m=streetMats(true),r=rng(681),shadow=shadowMat();
  const grass=mat(0xffffff,{map:pattern('grass','#6c825a','#364d36',32,32)}),gravel=mat(0xffffff,{map:pattern('cobble','#9e9076','#6f6756',3,10)});
  plane(root,460,470,grass,0,-.03,0);
  path(root,[[0,-160],[0,-107],[-9,-50],[3,-5],[9,55],[-24,120],[-35,158]],18,gravel);
  path(root,[[3,-5],[34,3],[69,12],[96,12],[132,26]],14,gravel);
  path(root,[[-9,-50],[-27,-53],[-49,-53]],13,gravel);path(root,[[9,55],[39,67],[66,68]],12,gravel);
  const water=basic(0xffffff,{map:texture(256,256,(c,w,h)=>{c.fillStyle='#507f89';c.fillRect(0,0,w,h);const rr=rng(31);for(let i=0;i<110;i++){c.globalAlpha=.1+rr()*.18;c.strokeStyle=i%2?'#c5e5db':'#304e56';c.beginPath();const x=rr()*w,y=rr()*h;c.moveTo(x,y);c.quadraticCurveTo(x+20,y+3,x+48,y);c.stroke()}},2,20)});
  plane(root,22,345,water,81,.021,0);
  // Flat bridge connects the banks, with walkable deck and solid rails.
  rect(data,81,-83,22,173,1);rect(data,81,91,22,138,1);
  box(root,33,.4,14,m.interior,81,.18,12);
  for(const s of [-1,1]){rect(data,81,12+s*7,32,1,4);box(root,33,.65,.7,m.wood,81,3.4,12+s*7);for(let i=0;i<7;i++)box(root,.6,3.5,.6,m.wood,66+i*5,1.9,12+s*7)}
  const homes=[
   [-51,-53,43,37,28,Math.PI/2,'MIST INN',true,0], [43,-76,38,35,24,-Math.PI/2,'LARK HOUSE',false,1],
   [-55,27,37,33,24,Math.PI/2,'FERN COTTAGE',false,2], [48,67,37,33,25,-Math.PI/2,'WINDMILL',false,3],
   [-48,111,35,31,23,0,'HILL HOUSE',false,1], [117,-86,32,29,23,Math.PI,'RIVER HOUSE',false,0],
   [119,91,32,29,23,Math.PI,'WILLOW END',false,2]
  ];
  for(const [x,z,w,d,h,angle,title,enter,idx] of homes)makeBuilding(world,{x,z,w,d,h,angle,title,enter,wall:m.plaster[idx],roof:m.roof[idx%3],awning:enter},m);
  // Village well, flowerbeds, seating and boundary trees at real scale.
  floorShadow(root,-4,-13,25,shadow);cyl(root,9,10,1.4,m.stone,-4,.7,-13,12);cyl(root,7.7,7.7,.3,water,-4,1.53,-13,40);ring(root,8.1,.8,m.gold,-4,1.8,-13);
  for(const s of [-1,1])box(root,.9,13,.9,m.wood,-4+s*7.6,6.5,-13);
  for(const s of [-1,1]){const roof=box(root,10,.85,10,m.roof[0],-4+s*4,14,-13);roof.rotation.z=-s*.48}
  circle(data,-4,-13,10,14);bench(root,data,15,-25,Math.PI/2,m);
  for(const [x,z] of [[-24,-26],[29,-12],[-78,-12],[-65,70],[114,50],[120,-25],[-102,0]]){
   box(root,10,.42,5,m.stone,x,.2,z);
  }
  // Hills, conifers and deciduous groves create a landscape beyond the village.
  const hill=basic('#4b6555'),hill2=basic('#697e65');
  for(let i=0;i<20;i++){const a=i*TAU/20,rad=250+r()*32;const o=mesh(root,new T.IcosahedronGeometry(52+r()*28,1),i%2?hill:hill2,Math.cos(a)*rad,-22+r()*3,Math.sin(a)*rad);o.scale.y=.68+r()*.45}
  for(let i=0;i<36;i++){const a=i*TAU/36,rad=185+r()*30;tree(root,data,Math.cos(a)*rad,Math.sin(a)*rad,21+r()*25,m,i+7,false)}
  for(const [x,z] of [[-103,-115],[-102,-49],[-112,51],[-87,119],[-20,151],[35,137],[60,-124],[116,-142],[123,141],[32,25],[-31,46],[-23,-102]])floorShadow(root,x,z,25,shadow);
  return world;
 }
 function vault(room){
  const world=makeWorld(room),{root,data}=world;
  const marble=mat(0xffffff,{map:pattern('marble','#493b36','#9b8059',7,12)}),trim=mat('#6c4b35'),stone=mat('#4c3e38'),dark=mat('#29252c'),bronze=mat('#95662d',{metalness:.38,roughness:.46}),glow=basic('#ffe0a3'),panel=mat('#312a2e',{map:pattern('brick','#4c3d3d','#34272d',7,6)}),rug=mat(0xffffff,{map:texture(256,1024,(c,w,h)=>{c.fillStyle='#682f3b';c.fillRect(0,0,w,h);c.strokeStyle='#b98a52';c.lineWidth=4;c.strokeRect(12,6,w-24,h-12);c.lineWidth=1.5;c.strokeRect(21,8,w-42,h-16);for(let y=40;y<h;y+=100){c.strokeStyle='#9d6544';c.beginPath();c.moveTo(w/2,y-28);c.lineTo(w/2+25,y);c.lineTo(w/2,y+28);c.lineTo(w/2-25,y);c.closePath();c.stroke()}},1,3)});
  plane(root,182,282,marble,0,0,21);
  const wall=(w,h,d,x,z)=>{box(root,w,h,d,panel,x,h/2,z);rect(data,x,z,w,d,h)};
  wall(4,63,278,-89,21);wall(4,63,278,89,21);wall(181,63,4,0,-116);wall(181,63,4,0,158);box(root,180,3,278,dark,0,64.5,21);
  plane(root,22,164,rug,0,.018,-24);
  for(const z of [-37,77]){
   for(const s of [-1,1])wall(55,62,4,s*61.5,z);
   // A wide ceremonial passage gives a view through the connected rooms.
   box(root,68,13,4,panel,0,56.5,z);
   const arc=mesh(root,new T.TorusGeometry(33.8,1.7,10,44,Math.PI),bronze,0,15,z-2.5);
   for(const s of [-1,1]){box(root,3.6,16,5,trim,s*33.5,8,z);box(root,.7,16,5.2,bronze,s*31.6,8,z)}
   for(const s of [-1,1]){box(root,15,25,.8,trim,s*59,20,z-2.8);box(root,12,20,.5,dark,s*59,20,z-3.3);mesh(root,new T.OctahedronGeometry(2.5),glow,s*59,20,z-4.1)}

  }
  for(const s of [-1,1]){
   for(const y of [3,9,39,57])box(root,4,1.2,270,y===9||y===57?bronze:trim,s*86,y,21);
   for(const z of [-79,-12,34,106,143]){
    const x=s*76;box(root,13,2,13,trim,x,1,z);cyl(root,3.9,5.4,52,stone,x,28,z,16);box(root,12,3,12,trim,x,56.5,z);box(root,12,.7,12,bronze,x,58.3,z);circle(data,x,z,8.5,60);
   }
   for(const z of [-9,37]){
    box(root,21,7,27,dark,s*57,3.5,z);box(root,21.6,.7,27.6,bronze,s*57,7.25,z);rect(data,s*57,z,21,27,8);
    box(root,21.8,.75,28,trim,s*57,.38,z);
    for(let i=0;i<3;i++){
     const zz=z-8+i*8;box(root,.75,4.5,6.7,trim,s*(57-10.65),3.7,zz);
     box(root,.35,3.4,5.4,dark,s*(57-11.1),3.7,zz);
     mesh(root,new T.OctahedronGeometry(.75),bronze,s*(57-11.8),3.7,zz);
     box(root,4,1.0,4.5,trim,s*54,8,z-7+i*6)
    }
    // Deep, lit wall niches, shelves and panels.
    box(root,1.5,30,25,trim,s*86,24,z);box(root,1.7,26,21,dark,s*85,24,z);
    for(let i=0;i<4;i++)box(root,2.2,.6,22,bronze,s*84,14+i*6,z);
   }
   for(const z of [-75,0,53,116]){
    box(root,1.8,24,5,trim,s*86,22,z);
    mesh(root,new T.OctahedronGeometry(2.0),glow,s*83,25,z);
   }
  }
  // Architectural ribs and wall pilasters give every chamber its own depth.
  for(const z of [-96,-60,-20,22,58,95,139]){
   for(const s of [-1,1]){box(root,4,39,4,trim,s*83,19.5,z);box(root,5,.85,5,bronze,s*83,39,z)}
   const rib=box(root,174,2.0,3.5,trim,0,61,z);box(root,174,.5,.7,bronze,0,59.8,z);
  }
  for(const x of [-34,34]){
   box(root,13,1.4,20,trim,x,.7,-91);cyl(root,3.2,4.3,8,stone,x,5,-91,10);
   const top=mesh(root,new T.TorusGeometry(3.6,.35,8,32),bronze,x,13,-91);top.rotation.y=.55;
   mesh(root,new T.OctahedronGeometry(1.4),glow,x,13,-91);circle(data,x,-91,5,15);
  }
  ring(root,19,.5,bronze,0,.03,15);ring(root,21,.8,bronze,0,.03,15);
  for(const z of [-76,14,125]){
   const g=new T.Group();g.position.set(0,46,z);root.add(g);
   cyl(g,.3,.3,18,bronze,0,9,0,8);
   const rim=mesh(g,new T.TorusGeometry(z===14?13:9,.55,10,48),bronze);rim.rotation.x=Math.PI/2;
   for(let i=0;i<12;i++){const a=i*TAU/12,rr=z===14?13:9;mesh(g,new T.SphereGeometry(.75,10,8),glow,Math.cos(a)*rr,1,Math.sin(a)*rr)}
  }
  // The vault's own mechanism and treasure alcoves form the destination.
  const disk=mesh(root,new T.CylinderGeometry(24,24,3,64),dark,0,27,154);disk.rotation.x=Math.PI/2;
  for(const rr of [23,19,8])mesh(root,new T.TorusGeometry(rr,.95,12,64),bronze,0,27,152);
  for(let i=0;i<12;i++){const a=i*TAU/12;const b=box(root,1.5,11,1.5,bronze,Math.cos(a)*12,27+Math.sin(a)*12,151);b.rotation.z=a-Math.PI/2}
  const seal=mesh(root,new T.OctahedronGeometry(4),glow,0,27,150);
  for(const s of [-1,1]){
   for(const z of [101,131]){box(root,18,2,22,trim,s*54,1,z)}
   box(root,20,2.2,33,trim,s*52,1.1,116);
   for(let i=0;i<3;i++){const x=s*(63+i*4);box(root,3,17,32,bronze,x,8.5,122);rect(data,x,122,3,32,17)}
  }
  for(const s of [-1,1])for(const z of [-95,-55,100])ring(root,8,.35,bronze,s*30,.025,z);
  return world;
 }
 async function load(room){
  const world=room.theme==='bank'?vault(room):room.theme==='street'?street(room):village(room);
  LocalArchitecture.batch(world.root);
  // Load existing independent assets only; original scene layout is never read.
  const loader=new T.GLTFLoader();
  await Promise.all((room.props||[]).map(async p=>{
   const asset=await loader.loadAsync(p.url),scale=p.height/Math.max(.01,p.size[1]);
   p.placements.forEach(([x,y,z,r],i)=>{const object=i?asset.scene.clone(true):asset.scene;object.scale.setScalar(scale);object.position.set(x,y,z);object.rotation.y=r;world.root.add(object);const radius=p.collisionRadius??Math.min(12,Math.max(p.size[0],p.size[2])*scale*.42);if(radius>0.8)circle(world.data,x,z,radius,p.height);if(p.tree)world.data.cameraCanopies.push({x,z,radius:Math.min(15,Math.max(p.size[0],p.size[2])*scale*.46),minY:p.height*.43,maxY:p.height})});
  }));
  return world.root;
 }
 // Geometry-independent navigation; rectangle walls preserve real door openings.
 function inside(p,o,pad=0){return Math.abs(p.x-o.x)<o.w/2+pad&&Math.abs(p.z-o.z)<o.d/2+pad}
 function walkable(p,data){
  const b=data.walkBounds;if(p.x<b.minX||p.x>b.maxX||p.z<b.minZ||p.z>b.maxZ)return false;
  return !data.walkRects.some(r=>inside(p,r,PERSON))&&!data.walkObstacles.some(r=>Math.hypot(p.x-r.x,p.z-r.z)<r.radius+PERSON)
 }
 function move(current,desired,data){
  const b=data.walkBounds,x=clamp(desired.x,b.minX,b.maxX),z=clamp(desired.z,b.minZ,b.maxZ),q=new T.Vector3(x,0,z);
  if(walkable(q,data))return q;
  q.z=current.z;if(walkable(q,data))return q;q.x=current.x;q.z=z;if(walkable(q,data))return q;return current.clone()
 }
 function segmentClear(a,b,data){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.7));for(let i=1;i<=n;i++)if(!walkable({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n},data))return false;return true}
 function route(start,destination,data){
  const b=data.walkBounds,step=4,cols=Math.floor((b.maxX-b.minX)/step)+1,rows=Math.floor((b.maxZ-b.minZ)/step)+1,total=cols*rows;
  const point=i=>new T.Vector3(b.minX+(i%cols)*step,0,b.minZ+Math.floor(i/cols)*step);
  const dest=new T.Vector3(clamp(destination.x,b.minX,b.maxX),0,clamp(destination.z,b.minZ,b.maxZ));
  if(segmentClear(start,dest,data))return [dest];
  const cells=new Uint8Array(total);for(let i=0;i<total;i++)cells[i]=walkable(point(i),data)?1:0;
  const near=(p,visible=false)=>{
   let best=-1,cost=Infinity;for(let i=0;i<total;i++)if(cells[i]){const q=point(i),d=(q.x-p.x)**2+(q.z-p.z)**2;if(d<cost&&(!visible||segmentClear(p,q,data))){best=i;cost=d}}return best
  };
  const a=near(start,true),goal=near(dest);if(a<0||goal<0)return [];
  const prev=new Int32Array(total).fill(-1),q=new Int32Array(total);let head=0,tail=1;q[0]=a;prev[a]=a;
  while(head<tail){const i=q[head++];if(i===goal)break;const col=i%cols,row=Math.floor(i/cols);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   let x=col+dx,z=row+dz;if(x<0||x>=cols||z<0||z>=rows)continue;const j=z*cols+x;if(!cells[j]||prev[j]>=0||!segmentClear(point(i),point(j),data))continue;prev[j]=i;q[tail++]=j;
  }}
  if(prev[goal]<0)return [];
  const points=[];for(let i=goal;i!==a;i=prev[i])points.push(point(i));points.push(point(a));points.reverse();if(walkable(dest,data)&&segmentClear(points.at(-1),dest,data))points.push(dest);
  const smooth=[];let anchor=start;for(let i=0;i<points.length;){let j=points.length-1;while(j>i&&!segmentClear(anchor,points[j],data))j--;smooth.push(points[j]);anchor=points[j];i=j+1}return smooth
 }
 function camera(v,target,data){
  const b=data.cameraBounds,indoor=data.indoorRegions.find(r=>inside(target,r,-1));
  const cap=p=>{p.x=clamp(p.x,b.minX,b.maxX);p.y=clamp(p.y,b.minY,b.maxY);p.z=clamp(p.z,b.minZ,b.maxZ);if(indoor){p.x=clamp(p.x,indoor.x-indoor.w/2+3,indoor.x+indoor.w/2-3);p.z=clamp(p.z,indoor.z-indoor.d/2+3,indoor.z+indoor.d/2-3);p.y=Math.min(p.y,indoor.height-4)}return p};
  function clear(p){const n=Math.max(2,Math.ceil(p.distanceTo(target)/2));for(let i=1;i<=n;i++){const t=i/n,q={x:target.x+(p.x-target.x)*t,y:target.y+(p.y-target.y)*t,z:target.z+(p.z-target.z)*t};if(data.walkRects.some(r=>q.y<r.height+1&&inside(q,r,.6))||data.walkObstacles.some(r=>q.y<r.height+1&&Math.hypot(q.x-r.x,q.z-r.z)<r.radius)||data.cameraCanopies?.some(r=>q.y>r.minY&&q.y<r.maxY&&Math.hypot(q.x-r.x,q.z-r.z)<r.radius))return false}return true}
  cap(v);if(clear(v)&&v.distanceTo(target)>18)return v;
  const angle=Math.atan2(v.z-target.z,v.x-target.x),range=indoor?21:37,height=indoor?12:18;
  for(const turn of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){const a=angle+turn*Math.PI/6,q=cap(new T.Vector3(target.x+Math.cos(a)*range,target.y+height,target.z+Math.sin(a)*range));if(q.distanceTo(target)>(indoor?12:18)&&clear(q)){v.copy(q);return v}}
  for(let i=.9;i>=.2;i-=.1){const q=v.clone().lerp(target,1-i);if(clear(q)){v.copy(q);return v}}return v;
 }
 window.LocalExploration={load,walkable,move,route,camera,buildGeometry:room=>room.theme==='bank'?vault(room):room.theme==='street'?street(room):village(room)};
})();
