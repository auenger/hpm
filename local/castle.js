import {loadCastleModels} from './load-castle-models.js';
import {castleLighting} from './castle-lighting.js';
import {createRider} from './castle-rider.js';
const query = new URLSearchParams(location.search);
const hours = ['dawn','day','dusk','night'];
const time = hours.includes(query.get('time')) ? query.get('time') : 'day';
const night = time === 'night';
const destination = query.get('location');
let place;

const locations = ['castle','hall','bridge','pitch'];
for (const hour of hours) {
  const params = new URLSearchParams(query);
  params.set('time',hour);
  document.getElementById(hour).href = '/local/castle.html?'+params;
}
document.body.classList.toggle('night', night);
document.body.classList.add(time);
document.getElementById(time).setAttribute('aria-current', 'page');
const status = document.querySelector('#status');
const riderBase = '/release-build/castle/';
const base = destination ? '/release-build/native-locations/' : riderBase;
let views = [
  ['城堡全景', [2010, 1060, -1820], [230, 635, 290]],
  ['礼堂前庭', [1420, 1470, 1570], [590, 510, 640]],
  ['高架桥', [-1050, 580, -980], [-175, 375, -75]],
  ['魁地奇球场', [2290, 740, 3620], [1425, 185, 2694]],
];

async function start() {
  const stage = document.querySelector('#view');
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.outputEncoding = THREE.sRGBEncoding;
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  if (destination) {
    const catalog = await fetch('/local/native-locations.json').then(r=>r.json());
    place = catalog.find(p=>p.id===destination);
    if (!place) throw Error('没有找到这个地点');
    document.title = place.title + ' · 场景漫游';
    document.querySelector('h1').textContent = place.title;
    stage.setAttribute('aria-label',place.title+'三维视图');
    const nav = document.querySelector('.hours');
    nav.setAttribute('aria-label','同地区场景');
    nav.replaceChildren(...catalog.filter(p=>p.region===place.region).map(p=>{
      const link=document.createElement('a');
      // This page sets its HTML base to the archive root.
      link.href='/local/castle.html?location='+encodeURIComponent(p.id);
      link.textContent=p.title.split(' · ').pop();
      if(p.id===destination)link.setAttribute('aria-current','page');return link;
    }));
    const bg={day:0xb5ced1,snow:0xc3cfd6,night:0x253449,indoor:0x453a34,vault:0x322924,ministry:0x354340}[place.sky];
    scene.background=new THREE.Color(bg);
    if (['day','night','snow'].includes(place.sky)) scene.fog=new THREE.FogExp2(bg,.00045);
  } else scene.fog = new THREE.FogExp2(night ? 0x344457 : time==='dusk' ? 0xc29d80 : time==='dawn' ? 0xc6b5b2 : 0xabcbd6, night ? .00017 : .00024);
  const manifest = await fetch(base + (destination || (night ? 'huogewozi_heiye' : 'huogewozi')) + '.json');
  if (!manifest.ok) throw new Error('缺少场景资源包');
  const {groups,ground,lighting:info,spawn,views:nativeViews} = await manifest.json();
  if (!place && time==='dusk') {
    const response=await fetch(base+'sunset.json');
    if (!response.ok) throw Error('缺少夕阳天空资源');
    const weather=await response.json();
    const daySky=groups.findIndex(g=>g.name==='huogewozi_sky');
    if (daySky>=0) groups.splice(daySky,1,...weather);
  }
  let stops;
  if (place) {
    views = nativeViews.slice(0,4).map((v,i)=>['原景视角 '+(i+1),v.eye,v.target]);
    // Walking starts on the exported floor. Other preset views are for overview.
    const bearing=Math.atan2(views[0][2][0]-views[0][1][0],views[0][2][2]-views[0][1][2]);
    stops=views.map(()=>({position:spawn,bearing,facing:bearing}));
  }
  const lighting = await castleLighting(scene,renderer,time,info,base,place,spawn);
  const camera = new THREE.PerspectiveCamera(46, 1, 1, 40000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.maxDistance = 16000;
  controls.minDistance = 5;
  controls.maxPolarAngle = Math.PI * .96;
  const storyProps=[];
  let dirty = true;
  controls.addEventListener('change', () => { dirty = true; });
  function resize() {
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    dirty = true;
  }
  addEventListener('resize', resize);
  resize();
  const places = document.getElementById('places');
  let rider, selected = place ? 0 : Math.max(0,locations.indexOf(query.get('place'))), overview = false;
  function visit(index,walk = false) {
    selected = index;
    for(const prop of storyProps) prop.visible=overview && index>0;
    if (rider && !overview) rider.visit(index,walk);
    else {
      const [, eye, target] = views[index];
      camera.position.fromArray(eye);
      controls.target.fromArray(target);
      controls.update();
    }
    [...places.children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  }
  views.forEach(([name], index) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = () => {if(place && rider && !overview) document.querySelector('#overview').click(); visit(index);};
    places.append(button);
  });
  visit(selected);
  const keys = new Set();
  addEventListener('keydown', e => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[wasdrf]$/i.test(e.key)) keys.add(e.key.toLowerCase());
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  for (const button of document.querySelectorAll('[data-key]')) {
    button.onpointerdown = e => {button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);};
    button.onlostpointercapture = () => keys.delete(button.dataset.key);
  }
  const delta = new THREE.Vector3(), forward = new THREE.Vector3(), right = new THREE.Vector3();
  const waterNormals = new Set();
  let previous = performance.now();
  renderer.setAnimationLoop(now => {
    if (rider && !overview) {
      rider.tick(Math.min((now-previous)/1000,.06),keys);
      lighting.update(rider.root.position);
      dirty = true;
    } else if (keys.size) {
      camera.getWorldDirection(forward);
      right.crossVectors(forward, camera.up).normalize();
      delta.set(0,0,0).addScaledVector(forward, keys.has('w') - keys.has('s'))
        .addScaledVector(right, keys.has('d') - keys.has('a'));
      delta.y += keys.has('r') - keys.has('f');
      delta.normalize().multiplyScalar(Math.min(now - previous, 60) * .75);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
    }
    previous = now;
    if (dirty) {
      if (overview) lighting.update(controls.target);
      for (const texture of waterNormals) texture.offset.x = (now*.000016)%1;
      renderer.render(scene, camera);
      dirty = false;
    }
  });

  const loader = new THREE.GLTFLoader();
  const models = await loadCastleModels({scene,loader,groups,base,place,time,lighting,onProgress(count) {
    dirty = true;
    status.textContent = '已载入 ' + count.toLocaleString() + ' 个节点';
  }});
  const {solids,landscape,loaded,failed} = models;
  storyProps.push(...models.storyProps);
  for (const texture of models.waterNormals) waterNormals.add(texture);
  // Trees and terrain stay in the wide map without redrawing their instances
  // into the small moving shadow map on every flight frame.
  for (const mesh of landscape) mesh.castShadow = true;
  lighting.bake(camera);
  for (const mesh of landscape) mesh.castShadow = false;
  status.textContent = '正在准备巫师和扫帚…';
  rider = await createRider({scene,camera,controls,loader,base:riderBase,groundBase:base,groundFile:ground,solids,stops});
  let parked;
  for (const hour of place?[]:hours) {
    const link = document.getElementById(hour);
    link.addEventListener('click', event => {
      const url = new URL(link.href);
      url.searchParams.set('place',locations[selected]);
      if (!overview && rider.walking) url.searchParams.set('mode','walk');
      else url.searchParams.delete('mode');
      link.href = url.href;
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        const view={url:url.href,overview,point:rider.root.position.toArray(),yaw:rider.root.rotation.y,
          walking:rider.walking,eye:camera.position.toArray(),target:controls.target.toArray()};
        try {sessionStorage.setItem('castle-time-view',JSON.stringify(view));} catch {}
      }
    });
  }
  const viewButton = document.querySelector('#overview');
  function switchView(walk = false) {
    rider.setActive(!overview);
    controls.enablePan = overview;
    controls.minDistance = overview ? 5 : 26;
    controls.maxDistance = overview ? 16000 : 110;
    controls.maxPolarAngle = overview ? Math.PI*.96 : Math.PI*.55;
    viewButton.textContent = overview ? (place?'巫师漫游':'返回巫师') : '全景观览';
    lighting.followRider(!overview);
    keys.clear();
    if (!overview && parked?.index === selected) {
      camera.position.copy(parked.eye); controls.target.copy(parked.target); controls.update();
    } else visit(selected,walk||Boolean(place));
    dirty = true;
  }
  viewButton.onclick = () => {
    if (!overview) parked = {index:selected,eye:camera.position.clone(),target:controls.target.clone()};
    overview = !overview; switchView();
  };
  viewButton.disabled = false;overview=Boolean(place);switchView(Boolean(place) || query.get('mode') === 'walk');
  if (!place) {
    try {
      const view=JSON.parse(sessionStorage.getItem('castle-time-view'));
      sessionStorage.removeItem('castle-time-view');
      if (view?.url===location.href && [view.point,view.eye,view.target].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)) && Number.isFinite(view.yaw)) {
        overview=view.overview;switchView(view.walking);rider.resume(view.point,view.yaw,view.walking);
        camera.position.fromArray(view.eye);controls.target.fromArray(view.target);controls.update();
      }
    } catch {}
  }
  status.textContent = loaded.toLocaleString() + ' 个场景节点';
  if (failed) status.textContent += ' · ' + failed + ' 组加载失败';
}
start().catch(error => { status.textContent = '无法打开场景 · ' + error.message; });
