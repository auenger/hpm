import {loadCastleModels} from './load-castle-models.js';
import {danceClip} from './tracked-dance.js';
import {makeoverLooks, prepareHandbag, stageMakeover, cues} from './mirror-makeover.js';

const T = THREE;
const byId = id => document.getElementById(id);
const stage = byId('stage'), audio = byId('audio'), status = byId('loading');
const assets = '/local/mirror-dance/', roomBase = '/local/common-room/room/';

const makeover = stage.dataset.scene === 'makeover';
const motionBase = makeover ? '/local/mirror-makeover/' : assets;

async function read(url, binary = false) {
  const response = await fetch(url);
  if (!response.ok) throw Error('无法读取 ' + url);
  return binary ? response.arrayBuffer() : response.json();
}

// Project a reflected camera onto the original, irregular glass outline.
// Its near clip plane follows the glass, excluding the wall behind the frame.
function makeMirror(glass, renderer, camera, scene) {
  glass.updateWorldMatrix(true, false);
  const {position, normal} = glass.geometry.attributes;
  const point = new T.Vector3().fromBufferAttribute(position, 0).applyMatrix4(glass.matrixWorld);
  const facing = new T.Vector3().fromBufferAttribute(normal, 0)
    .applyNormalMatrix(new T.Matrix3().getNormalMatrix(glass.matrixWorld));
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(facing, point);
  const reflected = camera.clone(), cameraPlane = new T.Plane(), gaze = new T.Vector3();
  const clip = new T.Vector4(), corner = new T.Vector4(), projection = new T.Matrix4();
  const target = new T.WebGLRenderTarget(540, 960, {minFilter:T.LinearFilter, magFilter:T.LinearFilter});
  glass.material = new T.ShaderMaterial({
    uniforms: {image:{value:target.texture}, projection:{value:projection}},
    vertexShader: `uniform mat4 projection;
      varying vec4 mirrorCoord;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        mirrorCoord = projection * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform sampler2D image;
      varying vec4 mirrorCoord;
      void main() {
        vec2 uv = 0.5 + 0.5 * mirrorCoord.xy / mirrorCoord.w;
        gl_FragColor = vec4(texture2D(image, uv).rgb * vec3(0.96, 0.985, 1.0), 1.0);
        #include <encodings_fragment>
      }`
  });
  return () => {
    reflected.position.copy(camera.position).addScaledVector(facing, -2 * plane.distanceToPoint(camera.position));
    camera.getWorldDirection(gaze).reflect(facing).add(reflected.position);
    reflected.up.copy(camera.up).reflect(facing);
    reflected.lookAt(gaze);
    reflected.updateMatrixWorld();
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    projection.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    cameraPlane.copy(plane).applyMatrix4(reflected.matrixWorldInverse);
    clip.set(...cameraPlane.normal.toArray(), cameraPlane.constant);
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    clip.multiplyScalar(2 / clip.dot(corner));
    const m = reflected.projectionMatrix.elements;
    m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert();
    glass.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, reflected);
    renderer.setRenderTarget(null);
    glass.visible = true;
  };
}

async function start() {
  const renderer = new T.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = T.sRGBEncoding;
  stage.append(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 9/16, .15, 500);
  scene.background = new T.Color(0x283730);
  const lights = SceneLighting.create(scene, renderer);
  lights.configure({sky:'indoor', origin:[0,8,28]}, null, 32);
  const loader = new T.GLTFLoader(), items = new Map(wearItems.map(item => [item.id,item]));
  const looks = makeover ? makeoverLooks(items) : [{dress:items.get('10453062'),hair:items.get('10450104')}];
  const [frame, pane, actor, motion, buffer, room] = await Promise.all([
    loader.loadAsync(assets+'frame.glb'), loader.loadAsync(assets+'glass.glb'),
    createBallroomAvatar('female', false, {hairColor:'#30292e',looks}),
    read(motionBase+'dance.json'), read(motionBase+'dance.bin',true), read(roomBase+'room.json')
  ]);
  const layout = await loadCastleModels({scene,loader,groups:room.groups,base:roomBase,
    place:{sky:'indoor'},time:'day',lighting:{},onProgress:()=>{}});
  if (layout.failed) throw Error('休息室模型载入不完整');
  const mirror = new T.Group();
  mirror.add(frame.scene, pane.scene);
  mirror.rotation.order = 'YXZ';
  mirror.rotation.set(-7*Math.PI/180, Math.PI, 0);
  mirror.scale.set(1.7, 1, 1);
  mirror.position.set(-3.5, .02, 20);
  SceneLighting.mark(frame.scene);
  scene.add(mirror, actor.root);
  actor.setEffectsEnabled(false);
  SceneLighting.mark(actor.root);
  actor.root.rotation.y = Math.PI;
  camera.position.set(-14, 10.2, 58);
  camera.lookAt(-1.0, 9.3, 26);
  let glass;
  pane.scene.traverse(node => {if (node.isMesh) glass = node});
  const reflect = makeMirror(glass,renderer,camera,scene);
  const applyWardrobe = makeover ? stageMakeover(actor, looks) : null;
  const handbag = makeover ? await prepareHandbag(actor, scene, items) : null;
  const dance = actor.mixer.clipAction(danceClip(motion,buffer,'镜前独舞'));
  dance.setLoop(T.LoopOnce,1).play(); dance.paused = true;
  const duration = Math.min(motion.frames / motion.fps, Number.isFinite(audio.duration) ? audio.duration : Infinity);
  byId('seek').max = duration;
  const clock = time => '0:'+String(Math.floor(time)).padStart(2,'0');
  function drawAt(time) {
    const t = Math.min(time,duration);
    const frameIndex = Math.min(t*motion.fps,motion.frames-1);
    const a = Math.floor(frameIndex), b = Math.ceil(frameIndex);
    const travel = T.MathUtils.lerp(motion.path[a],motion.path[b],frameIndex-a);
    actor.root.position.set(1+travel,0,30);
    dance.time = frameIndex/motion.fps;
    actor.mixer.update(0);
    if (makeover) {
      applyWardrobe(t);
      handbag(t >= cues.bag, T.MathUtils.lerp(motion.bagSwing[a], motion.bagSwing[b], frameIndex-a));
    }
    // Both views share the same light and the same dancer pose.
    renderer.shadowMap.needsUpdate = true;
    reflect();
    renderer.render(scene,camera);
    byId('seek').value = t;
    byId('clock').value = clock(t)+' / '+clock(duration);
  }
  renderer.shadowMap.autoUpdate = false;
  const draw = () => drawAt(audio.currentTime);
  new ResizeObserver(() => {
    renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    draw();
  }).observe(stage);
  async function play() {
    if (audio.ended) audio.currentTime=0;
    try {await audio.play()} catch {status.hidden=false;status.textContent='原声播放失败，请再次点击播放'}
  }
  byId('play').onclick = () => audio.paused ? play() : audio.pause();
  byId('restart').onclick = () => {audio.currentTime=0;play()};
  byId('seek').oninput = event => {
    const time = Number(event.target.value);
    audio.currentTime = time;
    drawAt(time);
  };
  byId('sound').onclick = () => {
    audio.muted = !audio.muted;
    byId('sound').setAttribute('aria-pressed',String(audio.muted));
    byId('sound').textContent = audio.muted ? '开启声音' : '静音';
  };
  audio.onseeked = draw;
  audio.onplay = () => {status.hidden=true;byId('play').textContent='暂停';renderer.setAnimationLoop(draw)};
  audio.onpause = audio.onended = () => {renderer.setAnimationLoop(null);byId('play').textContent=audio.ended?'再看一次':'播放';draw()};
  window.addEventListener('pagehide',()=>audio.pause());
  if (!audio.readyState) await new Promise((resolve,reject) => {
    if (audio.error) return reject(Error('舞曲原声读取失败'));
    audio.addEventListener('loadedmetadata',resolve,{once:true});
    audio.addEventListener('error',()=>reject(Error('舞曲原声读取失败')),{once:true});
  });
  for (const id of ['play','restart','seek']) byId(id).disabled=false;
  if (makeover) drawAt(cues.bag);
  draw(); status.hidden=true;
}
start().catch(error => {console.error(error);status.hidden=false;status.textContent='无法打开镜前舞台 · '+error.message});
