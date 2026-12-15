import {indexGround} from './castle-ground.js';

const T = THREE;
const castleStops = [
  {position:[-850,650,-850], bearing:.80, facing:2.37},
  {position:[357,419,-82], bearing:Math.PI/2, facing:Math.PI/2},
  {position:[-420,430,-84], bearing:Math.PI/2, facing:Math.PI/2},
  {position:[1425,160,2694], bearing:1.05, facing:1.05},
];

async function read(url, type) {
  const response = await fetch(url);
  if (!response.ok) throw Error('无法读取 ' + url.split('/').pop());
  return response[type]();
}

export function riderAction(actor,name,[frames,fps,channels]) {
  const tracks = [];
  for (const [bone,property,raw,packing] of channels) {
    if (!actor.rig.has(bone)) continue;
    const values = decodeMotionValues(property,raw,packing);
    const rotation = property === 'quaternion', width = rotation ? 4 : 3;
    if (bone === 'bip001' && property === 'position') {
      for (let i=3; i<values.length; i+=3) { values[i]=values[0]; values[i+2]=values[2]; }
    }
    const times = Float32Array.from({length:values.length/width}, (_,i)=>i/fps);
    const Track = rotation ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    tracks.push(new Track(bone+'.'+property,times,values));
  }
  return actor.mixer.clipAction(new T.AnimationClip(name,(frames-1)/fps,tracks));
}

export async function createRider({scene,camera,controls,loader,base,groundFile,solids,stops=castleStops,groundBase=base}) {
  const sex = ballroomStored('playerSex','male') === 'female' ? 'female' : 'male';
  const [actor, data, triangles] = await Promise.all([
    createBallroomAvatar(sex,true,{useDormBase:true}),
    read(base+sex+'-rider.json','json'), read(groundBase+groundFile,'arrayBuffer'),
  ]);
  const ground = indexGround(new Float32Array(triangles),stops===castleStops?-17:-Infinity);
  const broom = (await loader.loadAsync(base+data.broom)).scene;
  const root = new T.Group();
  root.add(actor.root,broom); scene.add(root);
  root.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  const actions = Object.fromEntries(Object.entries(data.motions).map(([k,v])=>[k,riderAction(actor,k,v)]));
  // Fill the short contact shadow where the local lamps dominate moonlight.
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 64;
  const ctx = stamp.getContext('2d'), shade = ctx.createRadialGradient(32,32,0,32,32,31);
  shade.addColorStop(0,'rgba(0,0,0,.78)'); shade.addColorStop(.4,'rgba(0,0,0,.42)'); shade.addColorStop(1,'transparent');
  ctx.fillStyle = shade; ctx.fillRect(0,0,64,64);
  const contact = new T.Mesh(new T.PlaneGeometry(1,1), new T.MeshBasicMaterial({
    map:new T.CanvasTexture(stamp),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  }));
  const surfaceNormal = new T.Vector3(), planeNormal = new T.Vector3(0,0,1);
  scene.add(contact);
  function groundShadow(below) {
    const height = position.y-below + (flying ? 14 : 0);
    contact.visible = Number.isFinite(height) && height < 34;
    if (!contact.visible) return;
    const dx = ground(position.x+1,position.z,below+2)-below;
    const dz = ground(position.x,position.z+1,below+2)-below;
    surfaceNormal.set(Math.abs(dx)<1 ? -dx : 0,1,Math.abs(dz)<1 ? -dz : 0).normalize();
    contact.quaternion.setFromUnitVectors(planeNormal,surfaceNormal);
    contact.position.set(position.x,below+.12,position.z);
    contact.scale.setScalar(8+Math.max(0,height)*.18);
    contact.material.opacity = .58*(1-T.MathUtils.smoothstep(height,0,34));
  }
  const left = actor.rig.get('bip001_l_hand')[0], right = actor.rig.get('bip001_r_hand')[0];
  const thigh = actor.rig.get('bip001_l_thigh')[0], otherThigh = actor.rig.get('bip001_r_thigh')[0];
  const a = new T.Vector3(), b = new T.Vector3(), seat = new T.Vector3(), grip = new T.Vector3();
  // The handle points along local +Z. Its grip and the saddle follow the pose.
  const gripPoint = new T.Vector3(0,0,5);
  const delta = new T.Vector3(), heading = new T.Vector3(), lateral = new T.Vector3();
  const ray = new T.Raycaster(), castFrom = new T.Vector3(), castDir = new T.Vector3();
  const intersections = [], segment = new T.Box3(), end = new T.Vector3();
  scene.updateMatrixWorld(true);
  const obstacles = solids.map(mesh => ({mesh, bounds:new T.Box3().setFromObject(mesh)}));
  function wallDistance(origin,direction,range) {
    ray.set(origin,direction); ray.far = range;
    intersections.length = 0;
    segment.makeEmpty().expandByPoint(origin).expandByPoint(end.copy(origin).addScaledVector(direction,range));
    for (const {mesh,bounds} of obstacles) {
      if (segment.intersectsBox(bounds)) ray.intersectObject(mesh,false,intersections);
    }
    return intersections[0]?.distance ?? Infinity;
  }
  const hall = document.querySelector('#hall');
  const hallPoint = new T.Vector3(424,418,-82), screen = new T.Vector3();
  function placeHallSign() {
    if (stops !== castleStops) return;
    hall.hidden = position.distanceToSquared(hallPoint)>125*125;
    if (hall.hidden) return;
    screen.copy(hallPoint).project(camera);
    hall.hidden = Math.abs(screen.x)>1 || Math.abs(screen.y)>1 || Math.abs(screen.z)>1;
    hall.style.left = ((screen.x+1)*50)+'%'; hall.style.top = ((1-screen.y)*50)+'%';
  }
  const position = root.position, button = document.querySelector('#flight');
  let groundLift = 0, flying = true, descending = false, active = true, current = '', lastMessage = '';
  function play(name) {
    if (current === name) return;
    if (current) actions[current].fadeOut(.22);
    const next = actions[name].reset();
    if (current) next.fadeIn(.22);
    next.play(); current = name;
  }
  function label(below) {
    const landable = Number.isFinite(below);
    const message = flying ? (descending ? '正在降落' : landable ? '扫帚飞行' : '上空 · 无落脚点') : '地面步行';
    if (message === lastMessage) return;
    lastMessage = message;
    document.querySelector('#travelMode').textContent = message;
    button.textContent = flying ? (descending ? '取消降落' : '降落') : '骑上扫帚';
    button.disabled = flying && !landable;
  }
  function launch() {
    flying = true; descending = false;
    position.y += 16;
    camera.position.y += 16; controls.target.y += 16;
  }
  button.onclick = () => {
    if (flying) descending = !descending;
    else launch();
  };
  function visit(index, walk = false) {
    const stop = stops[index];
    position.fromArray(stop.position);
    root.rotation.y = stop.facing;
    root.rotation.z = 0;
    const floor = ground(position.x,position.z,position.y+4);
    flying = !walk || !Number.isFinite(floor);
    if (!flying) position.y = floor;
    descending = false;
    current = ''; actor.mixer.stopAllAction();
    const distance = index === 0 ? 65 : 60;
    groundLift = flying ? 0 : 19;
    controls.target.copy(position).y += flying ? 27 : 12;
    camera.position.copy(controls.target);
    camera.position.x -= Math.sin(stop.bearing)*distance;
    camera.position.z -= Math.cos(stop.bearing)*distance;
    camera.position.y += (index === 0 ? -2 : 10) + groundLift;
    controls.update();
  }
  const localBone = (bone, v) => root.worldToLocal(bone.getWorldPosition(v));
  function mountBroom() {
    root.updateMatrixWorld(true);
    grip.copy(localBone(left,a)).lerp(localBone(right,b),.5);
    seat.copy(localBone(thigh,a)).lerp(localBone(otherThigh,b),.5);
    seat.y -= 1.0;
    const axis = b.subVectors(seat,grip).normalize();
    // Pitch the brush through the saddle while keeping its bristles upright.
    broom.quaternion.setFromAxisAngle(a.set(1,0,0),Math.atan2(axis.y,-axis.z));
    broom.position.copy(grip).sub(a.copy(gripPoint).applyQuaternion(broom.quaternion));
  }
  function tick(dt,keys) {
    if (!active) return;
    const oldY = position.y;
    if (!flying && keys.has('r')) launch();
    if (keys.has('r')) descending = false;
    camera.getWorldDirection(heading); heading.y = 0; heading.normalize();
    lateral.crossVectors(heading,camera.up).normalize();
    delta.copy(heading).multiplyScalar(keys.has('w')-keys.has('s')).addScaledVector(lateral,keys.has('d')-keys.has('a')).normalize();
    const moving = delta.lengthSq()>0;
    if (moving) {
      const target = Math.atan2(delta.x,delta.z);
      const turn = Math.atan2(Math.sin(target-root.rotation.y),Math.cos(target-root.rotation.y));
      root.rotation.y += turn * (1-Math.exp(-9*dt));
    }
    delta.multiplyScalar((flying ? 230 : 28)*dt);
    let below = ground(position.x+delta.x,position.z+delta.z,position.y+(flying?12:4));
    if (!flying && (!Number.isFinite(below) || Math.abs(below-position.y)>4)) {
      delta.set(0,0,0);
      below = position.y;
    }
    let landing = false;
    if (flying) {
      if (!Number.isFinite(below)) descending = false;
      const lift = keys.has('r') ? 1 : keys.has('f') || descending ? -1 : 0;
      const newY = Math.max(stops===castleStops?-1:-2000,Math.min(2800,position.y+lift*dt*(descending?210:140)));
      if (newY <= below + 2 && lift <= 0) {
        delta.y = below-position.y; landing = true;
      } else delta.y = newY-position.y;
    } else if (Number.isFinite(below)) delta.y = below-position.y;
    if (delta.lengthSq()>.00001) {
      castFrom.copy(position); castFrom.y += flying ? 18 : 6;
      const distance = delta.length();
      castDir.copy(delta).normalize();
      if (wallDistance(castFrom,castDir,distance+2) < distance+2) {
        delta.set(0,0,0); landing = false;
        descending = false;
      }
    }
    if (landing) {flying = false; descending = false;}
    position.add(delta);
    camera.position.add(delta); controls.target.add(delta);
    const targetY = position.y + (flying ? 27 : 12);
    const correction = (targetY-controls.target.y)*(1-Math.exp(-5*dt));
    controls.target.y += correction; camera.position.y += correction;
    const pitchStep = ((flying ? 0 : 19)-groundLift)*(1-Math.exp(-4*dt));
    camera.position.y += pitchStep; groundLift += pitchStep;
    // Keep the chase camera above the surface it is actually over.
    const floor = ground(camera.position.x,camera.position.z,Math.max(oldY,position.y)+35);
    camera.position.y = Math.max(camera.position.y,floor+5);
    controls.update();
    castDir.subVectors(camera.position,controls.target);
    const reach = castDir.length();
    if (reach>1) {
      castDir.normalize();
      const wall = wallDistance(controls.target,castDir,reach);
      if (wall < reach) camera.position.copy(controls.target).addScaledVector(castDir,Math.max(2,wall-1));
    }
    camera.updateMatrixWorld();
    placeHallSign();
    play(flying ? moving ? 'run_saoba' : 'idle_saoba' : moving && delta.lengthSq()>0 ? 'walk' : 'idle');
    actor.mixer.update(dt);
    window.OutfitFX?.step(actor.effects,dt,moving && delta.lengthSq()>0);
    broom.visible = flying;
    if (flying) mountBroom();
    groundShadow(below);
    label(below);
  }
  function resume(point,yaw,walk) {
    position.fromArray(point);
    root.rotation.y=yaw;
    const floor=ground(position.x,position.z,position.y+4);
    flying=!walk || !Number.isFinite(floor);
    if (!flying) position.y=floor;
    descending=false;groundLift=flying?0:19;
  }
  return {root,visit,tick,resume,get walking() { return !flying; },setActive(value) {
    active = value; root.visible = value; contact.visible = false;
    hall.hidden = true; button.hidden = !value; document.querySelector('#travelMode').hidden = !value;
  }};
}
