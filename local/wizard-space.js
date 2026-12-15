(()=>{
 const T=THREE,$=id=>document.getElementById(id),canvas=$('room');
 const renderer=new T.WebGLRenderer({canvas,antialias:true});
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.outputEncoding=T.sRGBEncoding;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.2,260);
 scene.background=new T.Color(0x191527);
 const orbit=new T.OrbitControls(camera,canvas);
 orbit.enableDamping=true;orbit.enablePan=false;orbit.minDistance=13;orbit.maxDistance=43;
 orbit.maxPolarAngle=1.73;orbit.minPolarAngle=.4;
 const sun=new T.DirectionalLight(0xffe2bc,.76);
 sun.position.set(-24,64,32);sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.065;
 Object.assign(sun.shadow.camera,{left:-51,right:51,top:51,bottom:-51,near:.5,far:155});
 sun.shadow.camera.updateProjectionMatrix();
 const ambient=new T.HemisphereLight(0xffecd8,0x90717a,.72);
 scene.add(sun,ambient);
 const lamp=new T.PointLight(0xffc473,.85,65);lamp.position.set(0,27,-7);scene.add(lamp);
 function resize(){
  camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<1?72:54;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);
 }
 addEventListener('resize',resize);resize();
 let seated=false,star=false,current,piano;
 function view(close){
  seated=close;
  $('tour').hidden=close;$('panel').hidden=!close;
  camera.position.set(...(close?[0,19,16]:[12,21,30]));
  orbit.target.set(0,close?5:13,close?-6:-5);orbit.update();
 }
 view(false);
 const loader=new T.GLTFLoader(),rooms=new Map();
 function halo(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d'),fill=g.createRadialGradient(64,64,0,64,64,64);
  fill.addColorStop(0,'#fff');fill.addColorStop(.2,'#ffffff65');fill.addColorStop(1,'#ffffff00');
  g.fillStyle=fill;g.fillRect(0,0,128,128);return new T.CanvasTexture(c);
 }
 const glow=halo();
 async function furnish(night){
  const group=new T.Group(),folder='../editable/models/levelsets_model/furniture/themes/';
  async function put(path,x=0,z=0,angle=0,y=0,scale=1){
   const obj=(await loader.loadAsync(folder+path+'.glb')).scene;
   obj.position.set(x,y,z);obj.rotation.y=angle;obj.scale.setScalar(scale);
   obj.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=!path.includes('wskj_')&&!path.includes('ditan');
    o.receiveShadow=true;
    if(path.includes('chuanghu')&&o.material.map?.image?.src?.includes('boli')){o.material.emissiveMap=o.material.map;o.material.emissive.setHex(night?0x647dff:0xffdfab)}
    if(o.material.map){o.material.map.wrapS=o.material.map.wrapT=T.RepeatWrapping;o.material.map.needsUpdate=true}});
   group.add(obj);return obj;
  }
  const shell='zhukongjian/wskj_'+(night?'xk':'zhu');
  const [instrument]=await Promise.all([
   put(night?'star/xkwh_xingkonggangqin':'zhukongjian/gudiangangqin',0,-17,0,0,.87),
   put(shell+'_01'),put(shell+'_d_01'),
   put(night?'star/xkwh_ditan':'common/lawenkelao_ditan',0,2,0,.25,.94),
   ...[-14,0,14].map(x=>put('sixueyuan/erqi/sxyjj02_chuanghu',x,-43,Math.PI,24)),
   put('sixueyuan/erqi/sxyjj02_penzai',-22,-13,1),put('sixueyuan/erqi/sxyjj02_penzai',22,-18),
   put('sixueyuan/erqi/sxyjj02_huaping',-20,5,0,4.4),
   put('star/xkwh_guizi01',-29,-25,.84+Math.PI),put('star/xkwh_guizi02',29,-25,Math.PI-.84),
   put('star/xkwh_luodideng',-18,-16),put('star/xkwh_luodideng',18,-16),
   put(night?'star/xkwh_shafa02':'common/heqipapi_changshafa',-30,4,-1.6,0,.8),
   put('common/lawenkelao_xiaochazhuo',-20,5),put('zhukongjian/maotouyingyouxiang',24,-7,2.45),
   put('star/xkwh_bilu',0,39,0),put('common/heqipapi_shafa',31,10,1.25),
   put('star/xkwh_xingxingdiaodeng',0,0,0,33)
  ]);
  for(const x of [-18,18]){
   const light=new T.PointLight(night?0x9dc4ff:0xff922f,1.45,36);
   light.position.set(x,25,-16);group.add(light);
   const flare=new T.Sprite(new T.SpriteMaterial({map:glow,color:night?0x91bdff:0xffc16d,opacity:.65,blending:T.AdditiveBlending,depthWrite:false}));
   flare.scale.setScalar(13);flare.position.copy(light.position);group.add(flare);
  }
  return {group,instrument};
 }
 async function swap(night){
  $('theme').disabled=true;$('status').textContent='正在布置琴房…';
  try{
   if(!rooms.has(night))rooms.set(night,await furnish(night));
   if(current)scene.remove(current);
   const entry=rooms.get(night);current=entry.group;piano=entry.instrument;scene.add(current);
   star=night;sun.color.setHex(night?0x8799e0:0xffdeb6);
   ambient.color.setHex(night?0x8884c1:0xffecd8);lamp.color.setHex(night?0x87bdff:0xffc473);
   $('theme').textContent=night?'切换古典':'切换星空';$('status').textContent='';
  }catch(error){console.error(error);$('status').textContent='房间加载失败，请检查本地模型'}
  finally{$('theme').disabled=false}
 }
 $('theme').onclick=()=>swap(!star);swap(false);
 $('sit').onclick=()=>view(true);$('back').onclick=()=>view(false);
 let start;
 canvas.addEventListener('pointerdown',e=>start=[e.clientX,e.clientY]);
 canvas.addEventListener('pointerup',e=>{
  if(seated||!piano||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
  const ray=new T.Raycaster();
  ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera);
  if(ray.intersectObject(piano,true).length)$('sit').click();
 });
 renderer.setAnimationLoop(()=>{orbit.update();renderer.render(scene,camera)});
})();
