import {nativeClip} from './native-clip.js';

const animals = [
  {name:'mooncalf',url:'/editable/models/model/monster/shenqidongwu/yuechishou/yuechishou.glb',x:-17,scale:.90,phase:0},
  {name:'niffler',url:'/editable/models/model/monster/xiuxiu_all/xiuxiu01.glb',x:15,scale:.59,phase:1.8},
  {name:'kneazle',url:'/local/common-room/kneazle.glb',x:-3,scale:.97,phase:.8}
];
export async function banquetCreatures(group, tableX, tracks) {
  const loader=new THREE.GLTFLoader();
  const troupe=await Promise.all(animals.map(async spec=>{
    const model=await loader.loadAsync(spec.url), root=model.scene;
    const clip=spec.name==='kneazle'?model.animations.find(c=>c.name==='run'):nativeClip(spec.name,tracks[spec.name]);
    const mixer=new THREE.AnimationMixer(root), action=mixer.clipAction(clip).play();
    action.paused=true;
    root.traverse(mesh=>{if(mesh.isSkinnedMesh) mesh.frustumCulled=false});
    root.scale.setScalar(spec.scale);
    SceneLighting.mark(root);
    group.add(root);
    return {root,action,clip,mixer,spec};
  }));
  return elapsed=>{
    for (const {root,action,clip,mixer,spec} of troupe) {
      const beat=elapsed*Math.PI*2/.60+spec.phase;
      const cat=spec.name==='kneazle';
      const step=cat?Math.sin(beat*.25):Math.sin(beat*.5);
      const leap=cat?2.1*(1-step*step):.65*Math.max(0,Math.sin(beat))**2;
      root.position.set(tableX+spec.x+step*(cat?6.8:.65),4.22+leap,28.3);
      root.rotation.set(0,Math.PI+(cat ? .90 : .47)*Math.cos(beat*(cat ? .25 : .5)),.11*Math.sin(beat),'YXZ');
      action.time=(elapsed*(cat?1.55:1.12)+spec.phase*.19)%clip.duration;
      mixer.update(0);
    }
  };
}
