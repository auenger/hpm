import {glassDeck} from './castle-sky-stage.js';
import {loadCastleModels} from './load-castle-models.js';
import {dialoguePlayer} from './dialogue-player.js';
import {performanceClip} from './castle-dusk-curves.js';
import {pivotContact} from './castle-dusk-footwork.js';
import {stageDirection} from './castle-dusk-direction.js';

const T = THREE;
const assets = '/local/castle-dusk-dance/';
const castle = '/release-build/castle/';
const el = id => document.getElementById(id);
const cast = [
  {dress:'10455955', hair:'10450168', color:'#28478d', faceItems:['10422001','10542032','10532003']},
  {dress:'10423089', hair:'10450068', color:'#493125', faceItems:['10422011','10542014','10532002']},
  {dress:'10454044', hair:'10450128', color:'#442938', faceItems:['10422020','10542022','10532007']},
  {dress:'10454088', hair:'10450075', color:'#dfc99f', faceItems:['10422026','10542020','10532006']},
  {dress:'10423117', hair:'10450286', color:'#25232b', faceItems:['10422007','10542016','10532005']}
];

async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('缺少演出资源 '+url);
  return response;
}

async function scenery(scene) {
  const [manifest,sunset] = await Promise.all(['huogewozi.json','sunset.json'].map(async file =>
    (await fetchAsset(castle+file)).json()));
  const groups = manifest.groups.filter(g =>
    /^(hgwzhp_|huogewozi_(dixing|shuimian|tree_(04|06|07|15))|hgwz_shuimian_pc)/.test(g.name) && !g.name.includes('zhangpeng'));
  const result = await loadCastleModels({scene,loader:new T.GLTFLoader(),groups:[...groups,...sunset],
    base:castle,time:'dusk',lighting:{},onProgress:()=>{}});
  if (result.failed) throw Error('黄昏城堡模型载入不完整');
  for(const mesh of scene.children){
    if(mesh.name==='hgwz_xiyang_sun'){
      mesh.material.blending=T.AdditiveBlending;
      mesh.material.color.setRGB(1.45,1.12,.88);
    }else if(mesh.name.includes('shuimian')){
      mesh.material=new T.MeshBasicMaterial({color:0x6f7789,side:T.DoubleSide});
    }
  }
}

async function performer(look,index,meta,items) {
  const actor = await createBallroomAvatar('female',false,{
    faceItems:look.faceItems,hairColor:look.color,
    looks:[{dress:items.get(look.dress),hair:items.get(look.hair)}]
  });
  actor.setEffectsEnabled(false);
  const response = await fetchAsset(assets+index+'.motion.gz');
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const samples = new Int16Array(bytes);
  const values = Float32Array.from(samples,(value,i)=>value/(i%7<3 ? 512 : 32767));
  const clip = performanceClip(meta,values.buffer,index,actor);
  const action = actor.mixer.clipAction(clip);
  action.setLoop(T.LoopOnce,1).play(); action.paused=true;
  return {actor,action,lockPivot:index===0?pivotContact(actor):null};
}

async function start() {
  const stage=el('stage'),audio=el('audio'),status=el('loading');
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.outputEncoding=T.sRGBEncoding;
  stage.append(renderer.domElement);
  const scene=new T.Scene();
  scene.background=new T.Color(0xe5b398);
  scene.fog=new T.FogExp2(0xcfac9e,.00019);
  scene.add(new T.HemisphereLight(0xffedde,0xaf9cae,.92));
  const sun=new T.DirectionalLight(0xffc086,1.45);
  sun.position.set(-.27,.32,.91);scene.add(sun);
  const company=new T.Group();
  // The castle overview looks from the lake towards the Great Hall and the towers.
  company.position.set(1829,635,-1670);
  company.rotation.y=Math.atan2(company.position.x-230,company.position.z-290);
  scene.add(company);
  const camera=new T.PerspectiveCamera(40,4/3,.18,40000);
  camera.rotation.order='YXZ'; company.add(camera);
  const fill=new T.DirectionalLight(0xf4eaff,1.02);
  fill.position.set(-9,16,20);company.add(fill,fill.target);
  const deck=new T.Group(); deck.scale.set(.35,.48,.35);company.add(deck);
  const lightFloor=glassDeck(deck);
  const items=new Map(wearItems.map(item=>[item.id,item]));
  const [meta,layout]=await Promise.all([
    fetchAsset(assets+'dance.json').then(r=>r.json()),
    fetchAsset(assets+'blocking.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b))
  ]);
  const stride=6+3*cast.length;
  if(layout.length!==meta.frames*stride)throw Error('镜头与站位数据不完整');
  const direct=stageDirection(layout,meta,cast.length);
  const [,dancers]=await Promise.all([scenery(scene),Promise.all(cast.map((look,i)=>performer(look,i,meta,items)))]);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),shade=ctx.createRadialGradient(32,32,0,32,32,31);
  shade.addColorStop(0,'rgba(53,28,57,.37)');shade.addColorStop(1,'rgba(53,28,57,0)');
  ctx.fillStyle=shade;ctx.fillRect(0,0,64,64);
  const shadowMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  const shadowShape=new T.PlaneGeometry(6,3.8);
  for(const dancer of dancers){
    company.add(dancer.actor.root);
    dancer.shadow=new T.Mesh(shadowShape,shadowMaterial);
    dancer.shadow.rotation.x=-Math.PI/2;company.add(dancer.shadow);
  }
  const seek=el('seek'),clock=el('clock');
  function render(){
    const t=audio.currentTime, f=Math.min(meta.frames-1,t*meta.fps);
    direct(camera,dancers,t);
    for(const {actor,action,lockPivot} of dancers){
      if(!actor.root.visible)continue;
      action.time=f/meta.fps;actor.mixer.update(0);
      lockPivot?.(t);
    }
    // glassDeck accepts coordinates in the Jump floor's original 0.68 scale.
    const lit=dancers.filter(d=>d.actor.root.visible);
    const mark=i=>lit[i%Math.max(1,lit.length)]?.actor.root.position.clone().multiplyScalar(.68/deck.scale.x)||new T.Vector3(100,0,100);
    lightFloor(t,mark(0),mark(1));
    renderer.render(scene,camera);
    seek.value=t;clock.value='0:'+String(Math.floor(t)).padStart(2,'0')+' / 0:30';
  }
  await dialoguePlayer({renderer,camera,stage,audio,status,render});
}
start().catch(error=>{console.error(error);el('loading').hidden=false;el('loading').textContent='无法打开黄昏舞台 · '+error.message});
