// Coordinates are in the original room. Heights correspond to the cushion,
// table and stone floor. Each move begins at the previous landing.
const cast = [
  {file:'ragdoll',scale:.55,start:[-24,4.6,12],moves:[
    [.52,1.49,[-8,8.3,12],3.6], [1.58,2.48,[.8,8.3,12],0],
    [10.93,11.68,[3.5,8.3,12.5],0], [11.7,12.57,[16.8,4.8,12.1],4.1],
    [19.0,19.82,[9.8,0,18],3.2], [19.82,20.95,[11.2,0,30],0],
    [21,22.56,[30,0,32],0], [26.3,28.5,[16.8,0,29.7],0],
    [30.1,30.88,[14.8,0,31.7],.82]
  ]},
  {file:'kneazle',scale:.90,start:[20,5.4,-12],moves:[
    [7.45,8.28,[6,8.2,-7.8],4.4], [8.28,9.34,[1,8.2,-2],0],
    [11.44,12.76,[-3,8.2,6.8],0],
    [18.55,19.43,[-6.6,8.3,12],0], [19.45,20.35,[-23.4,4.6,12.4],4.3],
    [25.25,26.12,[-17,0,21],2.6], [26.12,28.4,[-16.6,0,30.8],0],
    [32.2,33.05,[-15.6,0,32.2],.7]
  ]}
];
const T=THREE;

async function animal(spec,scene) {
  const model=await new T.GLTFLoader().loadAsync('/local/common-room/'+spec.file+'.glb');
  const root=model.scene;
  const mixer=new T.AnimationMixer(root);
  const actions=new Map(model.animations.map(clip=>{
    const a=mixer.clipAction(clip).play();a.paused=true;return [clip.name,a];
  }));
  const idle=actions.get('idle'),run=actions.get('run');
  let from=spec.start;
  const moves=spec.moves.map(([start,end,to,arc])=>{
    const yaw=Math.atan2(to[0]-from[0],to[2]-from[2]);
    const move={start,end,from,to,arc,yaw};from=to;return move;
  });
  root.scale.setScalar(spec.scale);
  root.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false});
  SceneLighting.mark(root);scene.add(root);
  return time=>{
    const index=moves.findLastIndex(m=>time>=m.start);
    const move=moves[Math.max(index,0)];
    const u=T.MathUtils.clamp((time-move.start)/(move.end-move.start),0,1);
    const weight=T.MathUtils.smoothstep(time,move.start-.01,move.start+.13)*
      (1-T.MathUtils.smoothstep(time,move.end-.11,move.end+.10));
    const {from,to,arc}=move;
    root.position.set(T.MathUtils.lerp(from[0],to[0],u),T.MathUtils.lerp(from[1],to[1],u)+4*arc*u*(1-u),T.MathUtils.lerp(from[2],to[2],u));
    const next=moves[index+1];
    const turn=next && index>=0 ? T.MathUtils.smoothstep(time,Math.max(move.end,next.start-.38),next.start) : 0;
    const yawDelta=next ? Math.atan2(Math.sin(next.yaw-move.yaw),Math.cos(next.yaw-move.yaw)) : 0;
    root.rotation.order='YXZ';root.rotation.y=move.yaw+yawDelta*turn;
    root.rotation.x=arc ? -.15*Math.sin(2*Math.PI*u) : 0;
    idle.setEffectiveWeight(1-weight);run.setEffectiveWeight(weight);
    idle.time=time%idle.getClip().duration;
    run.time=arc ? (.12+.72*u)*run.getClip().duration : (time*1.2)%run.getClip().duration;
    mixer.update(0);
  };
}
export async function roomPets(scene) {
  const update=await Promise.all(cast.map(spec=>animal(spec,scene)));
  return time=>update.forEach(pose=>pose(time));
}
