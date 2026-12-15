import {dialoguePlayer} from './dialogue-player.js';
import {nativeClip} from './native-clip.js';
import {loadCastleModels} from './load-castle-models.js';
import {roomPets} from './common-room-pets.js';
import {wordStickers} from './common-room-stickers.js';

const T = THREE;
const byId = id => document.getElementById(id);
const audio = byId('audio'), stage = byId('stage'), status = byId('loading');
const base = '/local/common-room/';
const finale = 28.7;
// The source is a mono mix. The cut sheet selects the speaker independently of
// the shot; the listener can stay on screen during the other speaker's line.
const cues = [
  [0, 'ask', 'wide', 'Spanish is easy, right?', '西班牙语很简单，对吗？'],
  [2.6, 'ask', 'single', 'How do you say “tomorrow” in Spanish?', '“明天”用西班牙语怎么说？'],
  [5.867, 'reply', 'single', 'Mañana.', '明天。'],
  [7.6, 'ask', 'single', 'Morning?', '早晨呢？'],
  [8.8, 'reply', 'single', 'Mañana.', '早晨。'],
  [9.667, 'ask', 'reverse', 'Spider?', '蜘蛛？'],
  [10.5, 'reply', 'pair', 'Araña.', '蜘蛛。'],
  [11.333, 'ask', 'reverse', 'Scratches?', '抓挠？'],
  [12.167, 'reply', 'pair', 'Araña.', '抓挠。'],
  [12.967, 'ask', 'reverse', 'Skill?', '技巧？'],
  [13.667, 'reply', 'pair', 'Maña.', '技巧。'],
  [14.333, 'ask', 'reverse', 'Spiderweb?', '蜘蛛网？'],
  [15.367, 'reply', 'pair', 'Telaraña.', '蜘蛛网。'],
  [16.167, 'ask', 'reverse', 'Strange?', '奇怪的？'],
  [16.8, 'reply', 'pair', 'Extraña.', '奇怪的。'],
  [17.733, 'ask', 'reverse', 'Spain?', '西班牙？'],
  [18.5, 'reply', 'pair', 'España.', '西班牙。'],
  [19.333, 'ask', 'reverse', 'Mountain?', '山？'],
  [20.033, 'reply', 'pair', 'Montaña.', '山。'],
  [21, 'ask', 'single', 'Try this.', '试试这句。'],
  [22.55, 'ask', 'push', 'Tomorrow morning,', '明天早上，'],
  [23.9, 'ask', 'push', 'the strange spider from Spain', '那只来自西班牙的奇怪蜘蛛，'],
  [25.55, 'ask', 'push', 'skillfully scratches the spiderweb on the mountain.', '灵巧地抓挠着山上的蜘蛛网。'],
  [finale, 'reply', 'final', 'Mañana por la mañana,', '明天早上，'],
  [30.05, 'reply', 'final', 'la extraña araña de España', '那只来自西班牙的奇怪蜘蛛，'],
  [31.9, 'reply', 'final', 'araña con maña la telaraña', '灵巧地抓挠着蜘蛛网，'],
  [33.9, 'reply', 'final', 'de la montaña.', '就在那座山上。']
];
async function read(name) {
  const response = await fetch(base + name);
  if (!response.ok) throw Error('资源读取失败 · ' + name);
  return response.json();
}
function action(actor, name, data, seatedReference) {
  const clip = nativeClip(name,data);
  if (seatedReference) T.AnimationUtils.makeClipAdditive(clip, 0, seatedReference);
  const result = actor.mixer.clipAction(clip);
  result.play();
  result.paused = true;
  return result;
}
// Each phrase borrows a passage from a native gesture. Source offsets avoid
// importing the standing arm swing that precedes and follows those gestures.
// [entry, exit, clip, source start, source end, strength]
const seatedPhrases = {
  ask: [
    [.32,2.32,'askPoint',.36,1.37,.78],
    [2.8,5.52,'ponder',.48,2.58,.92],
    [7.42,8.88,'askPoint',.45,1.18,.67],
    [9.56,11.35,'emphasis',.5,1.48,.84],
    [13.95,16.04,'ponder',1.28,2.76,.75],
    [19.15,21.03,'askPoint',.38,1.46,.86],
    [21.22,23.38,'emphasis',.55,1.75,.78],
    [24.05,28.25,'emphasis',1.75,4.06,.93]
  ],
  reply: [
    [1.08,2.65,'ponder',.46,1.38,.46],
    [5.62,7.42,'greet',.64,1.42,.75],
    [8.47,9.69,'affirm',.48,1.17,.85],
    [10.27,11.67,'emphasis',.42,1.23,.86],
    [13.29,14.49,'affirm',.72,1.5,.78],
    [15.02,17.01,'greet',1.24,2.29,.68],
    [18.32,20.94,'emphasis',1.61,2.94,.88]
  ],
  friend: [
    [3.64,6.79,'affirm',.62,1.48,.32],
    [10.14,12.77,'ponder',.48,2.09,.66],
    [14.3,16.56,'affirm',.58,1.62,.46],
    [23.48,26.92,'ponder',1.13,2.73,.50]
  ]
};
function seatedGestures(actor, role, clips, sit) {
  const actions = new Map();
  for (const [, , name] of seatedPhrases[role]) {
    if (!actions.has(name)) {
      const motion = action(actor, name, clips[name], sit.getClip());
      motion.enabled = false;
      actions.set(name, motion);
    }
  }
  let previous;
  return time => {
    if (previous) previous.enabled = false;
    const phrase = seatedPhrases[role].find(([start,end]) => time >= start && time < end);
    if (!phrase) return;
    const [start,end,name,from,to,strength] = phrase;
    const progress = (time-start)/(end-start);
    const lift = T.MathUtils.smoothstep(progress,0,.28);
    const release = 1-T.MathUtils.smoothstep(progress,.63,1);
    previous = actions.get(name);
    previous.enabled = true;
    previous.time = T.MathUtils.lerp(from,to,progress);
    previous.setEffectiveWeight(strength*lift*release);
  };
}
const cast = [
  {id:'ask', sex:'male', dress:'10430003', hair:'10451035', hairColor:'#39313d', seat:[-20.3,.55,2], yaw:1.42, end:[-10,0,32], scale:1},
  {id:'reply', sex:'female', dress:'1045312201', hair:'10450135', hairColor:'#dc81a7', seat:[14.4,1.05,2], yaw:-1.42, end:[.5,0,32], scale:.91},
  {id:'friend', sex:'female', dress:'10423008', hair:'10450068', hairColor:'#b97d91', seat:[14.7,.55,-7], yaw:-1.25, end:[10,0,29], scale:1}
];
async function performer(spec, motions) {
  const items = new Map(wearItems.map(item => [item.id,item]));
  const actor = await createBallroomAvatar(spec.sex,false,{withWand:spec.id==='ask',defaultWand:'10000016',hairColor:spec.hairColor,looks:[{dress:items.get(spec.dress),hair:items.get(spec.hair)}]});
  actor.setEffectsEnabled(false);
  const get = name => actor.rig.get(name)[0];
  let aimWand;
  if (actor.wand) {
    // Fingers are siblings of the hand on this rig. Read their animated
    // knuckles in hand space so both the handle and the tip follow the grip.
    const hand=get('bip001_l_hand'), thumb=get('bip001_l_finger0');
    const index=get('bip001_l_finger1'), joint=get('bip001_l_finger11');
    const knuckle=new T.Vector3(), tip=new T.Vector3(), grip=new T.Vector3();
    const wandAxis=new T.Vector3(0,1,0);
    hand.add(actor.wand);
    aimWand=()=>{
      hand.updateWorldMatrix(true,false);
      hand.worldToLocal(index.getWorldPosition(knuckle));
      hand.worldToLocal(joint.getWorldPosition(tip));
      hand.worldToLocal(thumb.getWorldPosition(grip));
      actor.wand.position.copy(grip.lerp(knuckle,.38));
      actor.wand.quaternion.setFromUnitVectors(wandAxis,tip.sub(knuckle).normalize());
    };
  }
  const sit = action(actor,'坐在沙发上',motions.sit_idle_shafa);
  const updateHands = seatedGestures(actor,spec.id,motions.gestures,sit);
  const reaction = spec.id === 'friend' ? action(actor,'伸懒腰',motions.sit_idle_shafa_01) : null;
  const stand = action(actor,'结尾合镜',spec.id === 'friend' ? motions.idle_hl : motions.bengdi_hd);
  const head = get('bip001_head'), focus = new T.Vector3();
  // Resolve face-space up/side into each lip's own parent axes in the bind
  // pose. Most of the articulation stays in the lips, with a small jaw drop.
  const controls = [
    ['mouth',0,-.048,.006], ['lips_bone_005',0,-.025,.008], ['lips_bone_002',0,.023,.014],
    ['lips_bone_001',0,.016,.01], ['lips_bone_003',0,.016,.01],
    ['lmouth_bone',.05,.012,0], ['rmouth_bone',-.05,.012,0],
    ['leyebrow_bone_001',0,.09,0], ['reyebrow_bone_001',0,.09,0]
  ].map(([name,x,y,z]) => {
    const bone = get(name);
    const inverse = bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
    return {name,bone,rest:bone.position.clone(),delta:new T.Vector3(x,y,z).applyQuaternion(inverse)};
  });
  const restHead = head.quaternion.clone(), nod = new T.Quaternion(), localTurn = new T.Quaternion();
  const headParent = head.parent.getWorldQuaternion(new T.Quaternion());
  const up = new T.Vector3(0,1,0).applyQuaternion(headParent.clone().invert());
  const side = new T.Vector3(1,0,0).applyQuaternion(headParent.clone().invert());
  let previousHead = null;
  const phase = spec.id === 'ask' ? .1 : spec.id === 'reply' ? .8 : 1.6;
  function pose(time, speaker, opening, bright) {
    const end = time >= finale;
    if(actor.wand)actor.wand.visible=!end;
    const active = speaker === spec.id;
    actor.root.position.fromArray(end ? spec.end : spec.seat);
    actor.root.rotation.y = end ? (spec.id === 'friend' ? -.15 : .04) : spec.yaw;
    actor.root.scale.setScalar(spec.scale);
    const reacting = reaction && time >= 17.733 && time < 21;
    sit.enabled = !end && !reacting;
    stand.enabled = end;
    if (reaction) reaction.enabled = Boolean(reacting);
    const current = end ? stand : reacting ? reaction : sit;
    const elapsed = end ? time - finale : reacting ? time - 17.733 : time;
    const offset = end && spec.id !== 'friend' ? 0 : phase;
    current.time = (elapsed + offset) % current.getClip().duration;
    // Constant tracks may be cached by AnimationMixer, so undo the previous
    // frame's additive facial pose before evaluating native motion.
    for (const row of controls) row.bone.position.copy(row.rest);
    head.quaternion.copy(previousHead || restHead);
    updateHands(time);
    actor.mixer.update(0);
    if (!previousHead) previousHead = new T.Quaternion();
    previousHead.copy(head.quaternion);
    const beat = Math.sin((time-finale)*6.4+offset);
    const pitch = end ? .058*beat : .035*Math.sin(time*2.1+phase) + (active ? .07*opening : 0);
    const turn = end ? .09*Math.sin(time*3+offset) : .055*Math.sin(time*1.3+phase);
    nod.setFromAxisAngle(side,pitch); localTurn.setFromAxisAngle(up,turn);
    head.quaternion.premultiply(nod).premultiply(localTurn);
    for (const row of controls) {
      row.rest.copy(row.bone.position);
      const weight = row.name.includes('eyebrow') ? (active ? opening : .17+.15*Math.cos(time*2+phase))
        : !active ? 0 : row.name.endsWith('mouth_bone') ? bright : opening;
      row.bone.position.addScaledVector(row.delta,weight);
    }
    if (end) actor.root.rotation.z = .022*beat;
    else actor.root.rotation.z = 0;
    head.getWorldPosition(focus);
    if(aimWand && !end)aimWand();
  }
  SceneLighting.mark(actor.root);
  return {root:actor.root,pose,focus};
}

async function start() {
  const renderer = new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputEncoding=T.sRGBEncoding;
  stage.prepend(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,16/9,.12,500);
  scene.background=new T.Color(0x22322e);
  const lights=SceneLighting.create(scene,renderer);
  lights.configure({sky:'indoor',origin:[0,8,3]},null,32);
  const [room,voice,male,female]=await Promise.all(['room/room.json','voice.json','male.json','female.json'].map(read));
  const [stickers,updatePets,geometry,...actors]=await Promise.all([
    wordStickers(renderer), roomPets(scene),
    loadCastleModels({scene,loader:new T.GLTFLoader(),groups:room.groups,base:base+'room/',place:{sky:'indoor'},
      time:'day',lighting:{},onProgress:()=>{}}),
    ...cast.map(person=>performer(person,person.sex==='male'?male:female))
  ]);
  if (geometry.failed) throw Error('休息室模型载入不完整');
  actors.forEach(actor=>scene.add(actor.root));
  const eye=new T.Vector3(), target=new T.Vector3();
  let lastCue=-1;
  function render() {
    const time=audio.currentTime;
    const cue=cues.findLastIndex(line=>line[0]<=time);
    const [,speaker,shot,spoken,translation]=cues[cue];
    if(cue!==lastCue){
      byId('spoken').textContent=spoken;byId('translation').textContent=translation;lastCue=cue;
    }
    const index=Math.min(voice.frames.length-1,time*voice.fps);
    const prev=voice.frames[Math.floor(index)],next=voice.frames[Math.ceil(index)],mix=index%1;
    const strength=T.MathUtils.lerp(prev[0],next[0],mix)/255, bright=T.MathUtils.lerp(prev[1],next[1],mix)/255;
    for(const actor of actors)actor.pose(time,speaker,strength,bright);
    updatePets(time);
    const lead=speaker==='ask'?0:1;
    target.copy(actors[lead].focus);
    let fov=37;
    if(shot==='wide'){
      eye.set(-1,15.7,53-time*.7);target.set(-2,9,0);
    }else if(time>=11.333 && time<12.967){
      const follow=T.MathUtils.smoothstep(time,11.6,12.68);
      eye.set(3+6*follow,15,35);target.set(5+7*follow,10.1,9.6);fov=39;
    }else if(time>=19.333 && time<21){
      const follow=T.MathUtils.smoothstep(time,19.38,20.55);
      eye.set(-5-5*follow,16,39);target.set(-7-8*follow,9.7,10.5);fov=39;
    }else if(shot==='final'){
      eye.set(-.4,12.4,65-(time-finale)*.25);target.set(0,8.0,31);fov=42;
    }else if(shot==='pair'){
      target.lerp(actors[2].focus,.43);target.y-=.7;
      eye.copy(target).add(new T.Vector3(-17,1.8,7));fov=38;
    }else{
      const dir=lead===0?1:-1;
      const distance=shot==='reverse'?18:shot==='push'?10.8-(time-22.55)*.22:12.8;
      target.y-=shot==='reverse'?1.15:.15;
      eye.set(target.x+dir*distance,target.y+1.1,target.z+distance*.32);
    }
    camera.fov=fov;camera.updateProjectionMatrix();camera.position.copy(eye);camera.lookAt(target);
    renderer.render(scene,camera);
    stickers(time,camera.aspect);
    byId('seek').value=time;byId('clock').value='0:'+String(Math.floor(time)).padStart(2,'0')+' / 0:35';
  }
  await dialoguePlayer({renderer,camera,stage,audio,status,render});
}
start().catch(error=>{console.error(error);status.hidden=false;status.textContent='无法打开休息室 · '+error.message});
