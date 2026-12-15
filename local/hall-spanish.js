import {loadCastleModels} from './load-castle-models.js';
import {banquetCreatures} from './hall-spanish-creatures.js';
import {hallStickers} from './hall-spanish-stickers.js';
import {nativeClip} from './native-clip.js';
import {dialoguePlayer} from './dialogue-player.js';

const T = THREE, el = id => document.getElementById(id);
const finale = 26.399, tableX = -94;
const hallBase = '/local/hall-dance/hall/';
const ask = 0, reply = 1;
// Speaker and camera are independent during the opening reaction.
const lines = [
  [0,ask,'Still easy?', '还觉得简单吗？'],
  [.833,-1,'',''],
  [2.033,ask,'Good!', '好！'],
  [3.05,ask,'The spider has neighbors.', '蜘蛛有邻居了。'],
  [4.95,ask,'Girl?', '小女孩？'],
  [5.333,reply,'Niña.', '小女孩。'],
  [6.300,ask,'Cabin?', '木屋？'],
  [6.933,reply,'Cabaña.', '木屋。'],
  [7.933,ask,'Doll?', '玩偶？'],
  [8.533,reply,'Muñeca.', '玩偶。'],
  [9.400,ask,'Wrist?', '手腕？'],
  [10.066,reply,'Muñeca.', '手腕。'],
  [10.999,ask,'She gives her a bath.', '她给她洗澡。'],
  [12.166,reply,'La baña.', '她给她洗澡。'],
  [12.866,ask,'She keeps her company.', '她陪着她。'],
  [13.666,reply,'La acompaña.', '她陪着她。'],
  [14.699,ask,'Now put them together.', '现在把它们连起来。'],
  [15.98,ask,'One breath.', '一口气说完。'],
  [16.866,reply,'No promise.', '我可不敢保证。'],
  [17.766,reply,'Mañana por la mañana,', '明天早上，'],
  [19.21,reply,'en una cabaña de la montaña,', '在山上的一间小木屋里，'],
  [20.599,ask,'una niña baña su muñeca,', '一个小女孩给她的玩偶洗澡，'],
  [21.799,reply,'mientras la extraña araña de España', '而那只来自西班牙的奇怪蜘蛛，'],
  [23.599,ask,'araña con maña la telaraña', '正灵巧地抓挠着蜘蛛网，'],
  [24.599,reply,'que la acompaña.', '那张陪着它的网。'],
  [finale,-1,'Mañana por la mañana,', '明天早上，'],
  [27.91,-1,'la extraña araña de España', '那只来自西班牙的奇怪蜘蛛，'],
  [29.63,-1,'araña con maña la telaraña', '灵巧地抓挠着蜘蛛网，'],
  [31.28,-1,'de la montaña.', '就在那座山上。']
];
const costumes = [
  ['male','921016','10451035','#332830'], ['female','10423006','10450135','#b27139'],
  ['female','10423008','10450068','#403234'], ['male','921018','10450067','#705943'],
  ['female','10423007','10450168','#342a29'], ['male','921019','10450053','#b8a788'],
  ['male','10453300','10450065','#7b5a49'], ['female','1045403002','10451028','#544051'],
  ['male','10453285','10451053','#322c30'], ['female','10423028','10450104','#6c4937']
];
// [costume, position along the table, foot height, distance across the hall].
const formation = [
  [0,4.4,6.92,39.5],[1,-5.4,6.92,38],
  [2,-32,6.92,36.5],[6,-20,6.92,38],[7,18,6.92,38],[5,28,6.92,35.5],
  [4,-48,6.92,72.5],[9,-30,6.92,75],[5,-20,6.92,75],[3,-6,6.92,75],
  [1,4,6.92,76.5],[2,20,6.92,75],[8,30,6.92,76.5],[4,45,6.92,75]
];

// Six members of the dance cast start at the benches in conversational pairs.
// Each pair sits across its own table or across the same table farther down.
const benches=new Map([
  [2,[-64,28.4,.16]], [3,[-61,47.7,Math.PI+.16]],
  [4,[-79,65.5,.18]], [5,[-76,85,Math.PI+.18]],
  [8,[-63,-50.98,.22]], [9,[-59,-31.48,Math.PI+.22]]
]);

function benchConversation(actor,motions,sex,seat,number) {
  const sit=nativeClip('长凳闲坐',motions.sit_idle_shafa);
  const idle=pausedAction(actor.mixer,sit);
  const gesture=nativeClip('同桌交谈',motions.gestures[sex==='male'?'askPoint':'greet']);
  T.AnimationUtils.makeClipAdditive(gesture,0,sit);
  const hands=pausedAction(actor.mixer,gesture);
  const pairOffset=Math.floor(number/2)*1.37;
  return (time,end)=>{
    idle.enabled=hands.enabled=!end;
    if (end) return;
    const cycle=(time+pairOffset+(number%2)*2.3)%4.6;
    const progress=Math.min(1,cycle/2.3);
    const speaking=Math.sin(Math.PI*progress)**2;
    idle.time=(time+number*.46)%sit.duration;
    hands.time=.35+progress*Math.min(1.5,gesture.duration-.35);
    hands.setEffectiveWeight(.66*speaking);
    actor.mixer.update(0);
    actor.root.position.set(seat[0],.1,seat[1]);
    const listen=(1-speaking)*Math.sin(time*2.2+number);
    actor.root.rotation.set(.018*listen,seat[2]+.075*Math.sin(time*.95+number),.025*speaking,'YXZ');
  };
}

async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('资源读取失败 · '+url);
  return response.json();
}

// Share clothes and textures while binding every clone to its own animated bones.
function copyDancer(source) {
  const root=source.clone(true), originals=[], copies=[];
  source.traverse(node=>originals.push(node));
  root.traverse(node=>copies.push(node));
  const twins=new Map(originals.map((node,i)=>[node,copies[i]]));
  originals.forEach((node,i)=>{
    if (!node.isSkinnedMesh) return;
    copies[i].bind(new T.Skeleton(node.skeleton.bones.map(b=>twins.get(b)),node.skeleton.boneInverses),node.bindMatrix);
  });
  return {root,mixer:new T.AnimationMixer(root)};
}

function pausedAction(mixer, clip) {
  const action=mixer.clipAction(clip);
  action.play();
  action.paused=true;
  return action;
}

function twistingDance(data) {
  const clip=nativeClip('长桌扭摆',data);
  const index=clip.tracks.findIndex(track=>track.name==='upper.quaternion');
  const source=clip.tracks[index].createInterpolant();
  const times=[], values=[], pose=new T.Quaternion(), turn=new T.Quaternion(), up=new T.Vector3(0,1,0);
  // The upper rig pivots at the waist. Counterturn the shoulders above the
  // native footwork, sampling both ends of the cycle for clean loop playback.
  for (let i=0;i<data[0];i++) {
    const time=i/data[1], phase=i/(data[0]-1)*Math.PI*2*11;
    pose.fromArray(source.evaluate(time)).multiply(turn.setFromAxisAngle(up,-.75*Math.sin(phase)));
    times.push(time);
    values.push(...pose.toArray());
  }
  clip.tracks[index]=new T.QuaternionKeyframeTrack('upper.quaternion',times,values);
  // This rig stores forearms, hands and fingers beside the upper arm. Sweep
  // the whole chain around the animated shoulder to keep elbows connected.
  const forward=new T.Vector3(0,0,1), pivot=new T.Vector3(), offset=new T.Vector3();
  for (const side of ['l','r']) {
    const sign=side==='l'?1:-1, prefix='bip001_'+side+'_';
    const shoulder=clip.tracks.find(track=>track.name===prefix+'upperarm.position').createInterpolant();
    const wrist=clip.tracks.find(track=>track.name===prefix+'hand.position').createInterpolant();
    const turns=times.map((time,i)=>{
      const phase=i/(times.length-1)*Math.PI*2;
      const sweep=.50+.54*Math.sin(phase*5+sign*1.25)+.30*Math.cos(phase*2);
      const rotated=new T.Quaternion().setFromAxisAngle(forward,sign*sweep);
      const from=new T.Vector3().fromArray(wrist.evaluate(time))
        .sub(pivot.fromArray(shoulder.evaluate(time))).normalize().applyQuaternion(rotated);
      // Open both arms into a V on the accent, then let the elbows fold again.
      const open=(1+Math.cos(phase*5+Math.PI*.14))/2;
      const to=new T.Vector3(sign*.92,.36+.28*Math.sin(phase*2),.27).normalize();
      const reach=new T.Quaternion().setFromUnitVectors(from,to);
      return rotated.premultiply(new T.Quaternion().slerp(reach,.94*open**1.4));
    });
    clip.tracks=clip.tracks.map(track=>{
      const [bone,property]=track.name.split('.');
      if (!bone.startsWith(prefix) || !/^(upperarm|forearm|hand|finger)/.test(bone.slice(prefix.length)) || property==='scale') return track;
      const original=track.createInterpolant(), samples=[];
      for (let i=0;i<times.length;i++) {
        turn.copy(turns[i]);
        const value=original.evaluate(times[i]);
        if (property==='position') {
          pivot.fromArray(shoulder.evaluate(times[i]));
          samples.push(...offset.fromArray(value).sub(pivot).applyQuaternion(turn).add(pivot).toArray());
        } else samples.push(...pose.fromArray(value).premultiply(turn).toArray());
      }
      return new track.constructor(track.name,times,samples);
    });
  }
  return clip;
}

function seatedPerformance(actor, motions, role) {
  const sit=nativeClip('长凳坐姿',motions.sit_idle_shafa);
  const idle=pausedAction(actor.mixer,sit);
  const names=role===ask?['askPoint','emphasis','ponder']:['affirm','greet','emphasis'];
  const hands=names.map(name=>{
    const clip=nativeClip(name,motions.gestures[name]);
    T.AnimationUtils.makeClipAdditive(clip,0,sit);
    return pausedAction(actor.mixer,clip);
  });
  const lips=[['mouth',-.048],['lips_bone_005',-.026],['lips_bone_002',.025],['lips_bone_001',.016],['lips_bone_003',.016]].map(([name,dy])=>{
    const bone=actor.rig.get(name)[0];
    const delta=new T.Vector3(0,dy,.009).applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
    return {bone,rest:bone.position.clone(),delta};
  });
  return (time, line, end, volume)=>{
    for (const lip of lips) lip.bone.position.copy(lip.rest);
    idle.enabled=!end;
    hands.forEach(h=>h.enabled=false);
    if (end) return;
    idle.time=(time+role*.63)%sit.duration;
    const [start,speaker]=lines[line];
    if (speaker===role) {
      const action=hands[line%hands.length], duration=lines[line+1][0]-start, progress=(time-start)/duration;
      action.enabled=true;
      action.time=(.35+progress*Math.min(duration,1.65))%action.getClip().duration;
      action.setEffectiveWeight(.80*Math.sin(Math.PI*progress)**2);
    }
    actor.mixer.update(0);
    for (const lip of lips) {
      lip.rest.copy(lip.bone.position);
      if (speaker===role) lip.bone.position.addScaledVector(lip.delta,volume);
    }
  };
}

async function start() {
  const stage=el('stage'),audio=el('audio'),status=el('loading');
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputEncoding=T.sRGBEncoding;
  stage.prepend(renderer.domElement);
  const camera=new T.PerspectiveCamera(39,16/9,.15,950),scene=new T.Scene();
  scene.background=new T.Color(0x48404a);
  const lighting=SceneLighting.create(scene,renderer);
  lighting.configure({sky:'indoor',origin:[tableX,8,44]},null,58);
  const items=new Map(wearItems.map(item=>[item.id,item]));
  const guests=new T.Group();
  const [hall,voice,male,female,updateAnimals,stickers,models]=await Promise.all([
    read(hallBase+'hall.json').then(room=>loadCastleModels({scene,loader:new T.GLTFLoader(),groups:room.groups,base:hallBase,place:{sky:'indoor'},time:'day',lighting:{},onProgress:()=>{}})),
    read('/local/hall-spanish/voice.json'),read('/local/common-room/male.json'),read('/local/common-room/female.json'),
    read('/local/hall-spanish/creatures.json').then(tracks=>banquetCreatures(guests,tableX,tracks)),
    hallStickers(renderer),
    Promise.all(costumes.map(async([sex,dress,hair,hairColor])=>{
      const actor=await createBallroomAvatar(sex,false,{hairColor,looks:[{dress:items.get(dress),hair:items.get(hair)}]});
      actor.setEffectsEnabled(false);
      SceneLighting.mark(actor.root);
      return actor;
    }))
  ]);
  if (hall.failed) throw Error('长桌场景载入不完整');
  const motions={male,female};
  const danceClips={male:twistingDance(male.bengdi_hd),female:twistingDance(female.bengdi_hd)};
  const used=new Set();
  const troupe=formation.map(([look],i)=>{
    const actor=used.has(look)?copyDancer(models[look].root):models[look];
    used.add(look);
    const dance=pausedAction(actor.mixer,danceClips[costumes[look][0]]);
    dance.enabled=false;
    const sex=costumes[look][0];
    const seated=i<2?seatedPerformance(actor,motions[sex],i):null;
    const chat=benches.has(i)?benchConversation(actor,motions[sex],sex,benches.get(i),[...benches.keys()].indexOf(i)):null;
    (seated||chat?scene:guests).add(actor.root);
    return {actor,dance,seated,chat};
  });
  const target=new T.Vector3(),eye=new T.Vector3();
  let lastLine=-1;
  function drawAt(time) {
    const end=time>=finale;
    const line=lines.findLastIndex(cue=>cue[0]<=time);
    if (line!==lastLine) {
      el('spoken').textContent=lines[line][2];
      el('translation').textContent=lines[line][3];
      lastLine=line;
    }
    if (end && !guests.parent) scene.add(guests);
    if (!end && guests.parent) scene.remove(guests);
    const level=voice.levels[Math.min(voice.levels.length-1,Math.floor(time*voice.fps))]/255;
    if (end) updateAnimals(time-finale);
    troupe.forEach(({actor,dance,seated,chat},i)=>{
      if (!end && !seated && !chat) return;
      const root=actor.root;
      dance.enabled=end;
      if (chat) {
        chat(time,end);
        if (!end) return;
      }
      if (seated) seated(time,line,end,level);
      if (!end) {
        root.position.set(tableX+(i===ask?1.2:-1.2),.1,i===ask?28.4:47.7);
        root.rotation.set(0,i===ask?-.11:Math.PI-.11,0);
        return;
      }
      const elapsed=time-finale, phase=(i%3)*.42;
      const beat=elapsed*Math.PI*2/.60+phase;
      const [,x,height,z]=formation[i];
      root.position.set(tableX+x+.94*Math.sin(beat),height+.48*Math.max(0,Math.cos(beat))**2,z);
      root.rotation.set(0,Math.PI+.63*Math.sin(beat)+.27*Math.sin(beat*.5),.11*Math.sin(beat));
      dance.time=(elapsed*1.03+phase*.42)%dance.getClip().duration;
      actor.mixer.update(0);
    });
    let fov=39;
    if (end) {
      const t=T.MathUtils.smoothstep(time,finale,finale+2);
      eye.set(tableX+2,28+1.5*t,-20-2*t);target.set(tableX,12.6,44); fov=44;
    } else if (time<1.60) {
      eye.set(tableX-26,22,51);target.set(tableX+3,8.8,37);fov=46;
    } else {
      const role=lines[line][1]===ask?ask:reply;
      const actor=troupe[role].actor;
      actor.root.updateMatrixWorld(true);
      actor.rig.get('bip001_head')[0].getWorldPosition(target);
      target.y+=.25;
      eye.copy(target);
      eye.x-=6.5;
      eye.y+=1.4;
      eye.z+=role===ask?14.5:-14.5;
      fov=time>=17.766?35:40;
    }
    camera.position.copy(eye);camera.lookAt(target);
    camera.fov=fov;camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    stickers(time,camera.aspect);
    el('seek').value=time;
    el('clock').value='0:'+String(Math.floor(time)).padStart(2,'0')+' / 0:33';
  }
  // Warm the crowd's skins and textures before the first dialogue frame.
  drawAt(finale);
  await dialoguePlayer({renderer,camera,stage,audio,status,render:()=>drawAt(audio.currentTime)});
}
start().catch(error=>{console.error(error);el('loading').hidden=false;el('loading').textContent='无法打开长桌剧场 · '+error.message});
