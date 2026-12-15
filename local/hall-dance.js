import {loadCastleModels} from './load-castle-models.js';
import {danceClip} from './tracked-dance.js';

const T = THREE;
const el = id => document.getElementById(id);
const stage = el('stage'), audio = el('audio'), status = el('loading');
const base = '/local/hall-dance/';
const cast = [
  {dress:'104531042', hair:'10450104', color:'#37292f'},
  {dress:'10453616', hair:'10450128', color:'#34232c'},
  {dress:'1045316802', hair:'10450168', color:'#ae704c'},
  {dress:'1045307502', hair:'10450096', color:'#352836'},
  {dress:'10453104', hair:'10450196', color:'#c4a378'}
];

async function asset(name, binary = false) {
  const res = await fetch(base + name);
  if (!res.ok) throw Error('无法载入 '+name);
  return binary ? res.arrayBuffer() : res.json();
}

async function start() {
  const renderer = new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputEncoding = T.sRGBEncoding;
  stage.append(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46.5,16/9,.2,950);
  scene.background = new T.Color(0x555261);
  const lighting = SceneLighting.create(scene,renderer);
  lighting.configure({sky:'indoor',origin:[-143,8,0]},null,35);
  const loader = new T.GLTFLoader(), items = new Map(wearItems.map(i=>[i.id,i]));
  const [room,motion,buffer] = await Promise.all([
    asset('hall/hall.json'), asset('ensemble.json'), asset('ensemble.bin',true)
  ]);
  const clip = danceClip(motion,buffer,'礼堂齐舞');
  async function performer(look) {
    const actor = await createBallroomAvatar('female',false,{
      hairColor:look.color, looks:[{dress:items.get(look.dress),hair:items.get(look.hair)}]
    });
    actor.setEffectsEnabled(false);
    actor.root.rotation.y = -Math.PI/2;
    SceneLighting.mark(actor.root);
    scene.add(actor.root);
    const action = actor.mixer.clipAction(clip);
    action.setLoop(T.LoopOnce,1).play();
    action.paused = true;
    return {actor,action};
  }
  const [hall, dancers] = await Promise.all([
    loadCastleModels({scene,loader,groups:room.groups,base:base+'hall/',place:{sky:'indoor'},time:'day',lighting:{},onProgress:()=>{}}),
    Promise.all(cast.map(performer))
  ]);
  if (hall.failed) throw Error('礼堂模型载入不完整');
  function drawAt(time) {
    const frame = Math.min(time*motion.fps,motion.frames-1);
    const a = Math.floor(frame), b = Math.ceil(frame), u = frame-a;
    const sway = T.MathUtils.lerp(motion.sway[a],motion.sway[b],u);
    // The waiting dancers follow the back of the queue. Each exit opens one
    // more space in the final row, on the same cues as the original staging.
    const spacing = 11.3;
    let cross = -2*spacing + sway;
    dancers.forEach(({actor,action},index) => {
      const start = .35 + (index-1)*1.48;
      const exit = index === 0 ? 1 : T.MathUtils.smoothstep(time,start,start+1.75);
      if (index > 0) cross += spacing*exit;
      actor.root.position.set(-142 + 4*index*(1-exit),0,cross);
      action.time = frame/motion.fps;
      actor.mixer.update(0);
    });
    const open = T.MathUtils.smootherstep(time,.35,6.54);
    const center = -15*(1-open);
    camera.fov = 40+6.5*open;
    camera.updateProjectionMatrix();
    camera.position.set(-175-11*open,11.8,center-1.5);
    camera.lookAt(-141,9.2,center);
    renderer.render(scene,camera);
    el('seek').value = time;
    el('clock').value = '0:'+String(Math.floor(time)).padStart(2,'0')+' / 0:14';
  }
  const draw = () => drawAt(audio.currentTime);
  new ResizeObserver(() => {
    renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    draw();
  }).observe(stage);
  async function play() {
    if (audio.ended) audio.currentTime=0;
    try {await audio.play()} catch {status.hidden=false;status.textContent='原声播放失败，请再次点击播放'}
  }
  el('play').onclick = () => audio.paused ? play() : audio.pause();
  el('restart').onclick = () => {audio.currentTime=0;play()};
  el('seek').oninput = e => {
    const time = Number(e.target.value);
    audio.currentTime=time;
    drawAt(time);
  };
  el('sound').onclick = () => {
    audio.muted=!audio.muted;
    el('sound').textContent=audio.muted?'开启声音':'静音';
    el('sound').setAttribute('aria-pressed',String(audio.muted));
  };
  audio.onseeked = draw;
  audio.onplay = () => {status.hidden=true;el('play').textContent='暂停';renderer.setAnimationLoop(draw)};
  audio.onpause = audio.onended = () => {renderer.setAnimationLoop(null);el('play').textContent=audio.ended?'再看一次':'播放';draw()};
  window.addEventListener('pagehide',()=>audio.pause());
  if (!audio.readyState) await new Promise((ok,fail) => {
    if (audio.error) return fail(Error('原声读取失败'));
    audio.addEventListener('loadedmetadata',ok,{once:true});
    audio.addEventListener('error',()=>fail(Error('原声读取失败')),{once:true});
  });
  el('seek').max = audio.duration;
  for (const id of ['play','restart','seek']) el(id).disabled=false;
  draw();status.hidden=true;
}
start().catch(error=>{console.error(error);status.hidden=false;status.textContent='无法打开礼堂齐舞 · '+error.message});
