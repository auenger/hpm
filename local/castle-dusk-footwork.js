// Travel is measured in the performer's coordinates. Each pair of steps ends
// on the shot's blocking mark. The first foot lands before the second lifts.
const passages = [
  [2.80,.76,[[-.8,0],[.8,0]]],
  [4.83,.64,[[-1.7,-.2],[1.3,0],[.85,.5]]],
  [5.60,.88,[[1,-.3],[-1.4,.45]]],
  [7.13,.86,[null,[-1.3,0],[1.1,.2]]],
  [9.05,.78,[[.9,-.4],[-1,.55]]],
  [10.23,1.12,[null,[1.4,-.2],[.55,1.2],[-1.25,.1]]],
  [13.85,1.06,[[1.6,.6],null,[1.15,-.6],[-1.4,0]]],
  [17.79,.8,[null,[-1,.8]]],
  [25.55,1.03,[[0,.85],[1.5,.1],[-1.6,0],[-1.75,-.25],[1.75,-.25]]]
];
const still={x:0,z:0,leftX:0,leftZ:0,leftY:0,rightX:0,rightZ:0,rightY:0};

export function footwork(time, id) {
  for(const [start,duration,travel] of passages){
    if(time<start || time>=start+duration || !travel[id])continue;
    const [dx,dz]=travel[id],u=(time-start)/duration;
    const first=Math.min(1,2*u),second=Math.max(0,2*u-1);
    const l=dx>=0?first:second,r=dx>=0?second:first;
    const left=THREE.MathUtils.smootherstep(l,0,1),right=THREE.MathUtils.smootherstep(r,0,1);
    const body=(left+right)/2;
    const lift=k=>.55*Math.sin(Math.PI*k)**2;
    return {x:(body-1)*dx,z:(body-1)*dz,
      leftX:(left-body)*dx,leftZ:(left-body)*dz,leftY:lift(l),
      rightX:(right-body)*dx,rightZ:(right-body)*dz,rightY:lift(r)};
  }
  return still;
}

// The game's thigh, shin and foot bones are siblings in the flattened rig.
// Solve in biped space, then write each result back through its actual parent.
export function plantLowerBody(meta, data, actor, id) {
  const T=THREE, v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), quat=()=>new T.Quaternion();
  const names=meta.bones, stride=names.length*7, axis=v(0,1,0);
  const joints=new Map();
  const biped=actor.root.getObjectByName('biped');
  actor.root.updateMatrixWorld(true);
  const inverse=biped.matrixWorld.clone().invert();
  for(const [i,name] of names.entries()){
    const node=actor.root.getObjectByName(name);
    const bind=inverse.clone().multiply(node.matrixWorld);
    const p=v(),q=quat();bind.decompose(p,q,v());
    joints.set(name,{index:i*7,parent:node.parent.name,p,q,position:p.clone(),rotation:q.clone()});
  }
  const lower=joints.get('lower'),upper=joints.get('upper');
  const upperOffset=upper.p.clone().sub(lower.p).applyQuaternion(lower.q.clone().invert());
  const relativeRoot=joints.get('bip001').q.clone().premultiply(lower.q.clone().invert());
  const legs=['l','r'].map((side,i)=>{
    const joint=part=>joints.get('bip001_'+side+'_'+part);
    const hip=joint('thigh'),knee=joint('calf'),foot=joint('foot'),toe=joint('toe0');
    const thigh=knee.p.clone().sub(hip.p),shin=foot.p.clone().sub(knee.p);
    const stance=v((i?-1:1)*(.50+.09*(id%3)),0,(i?-1:1)*(.22+.04*id));
    const cloth=names.filter(n=>n.startsWith('bone_'+side+'_clothes')).map(n=>joints.get(n));
    return {hip,knee,foot,toe,thigh,shin,stance,cloth};
  });
  const pivot=legs[1].toe.p.clone().add(legs[1].stance);
  const root=joints.get('bip001'),oldLower=quat(),oldUpper=quat();
  function write(j,frame){
    const dest=frame*stride+j.index,parent=joints.get(j.parent);
    let p=j.position,q=j.rotation;
    if(parent){
      const undo=parent.rotation.clone().invert();
      p=p.clone().sub(parent.position).applyQuaternion(undo);
      q=q.clone().premultiply(undo);
    }
    p.toArray(data,dest);q.normalize().toArray(data,dest+3);
  }
  for(let frame=0;frame<meta.frames;frame++){
    const t=frame/meta.fps, step=footwork(t,id);
    const turn=id===0 ? T.MathUtils.smootherstep(t,23.82,24.47) : 0;
    const spin=quat().setFromAxisAngle(axis,turn*2*Math.PI);
    const aroundPivot=p=>p.clone().sub(pivot).applyQuaternion(spin).add(pivot);
    const rotated=p=>p.clone().applyQuaternion(spin);
    oldLower.fromArray(data,frame*stride+lower.index+3);
    oldUpper.fromArray(data,frame*stride+upper.index+3);
    const weight=v(.14*(step.rightY-step.leftY),-.33-.12*(step.leftY+step.rightY),0);
    lower.position.copy(aroundPivot(lower.p)).add(rotated(weight));
    lower.rotation.copy(spin).multiply(lower.q);
    root.position.copy(lower.position);root.rotation.copy(lower.rotation).multiply(relativeRoot);
    upper.position.copy(upperOffset).applyQuaternion(lower.rotation).add(lower.position);
    upper.rotation.copy(oldLower).multiply(oldUpper);
    for(const joint of [lower,root,upper])write(joint,frame);
    for(const [i,leg] of legs.entries()){
      const {hip,knee,foot,toe,thigh,shin,stance,cloth}=leg;
      hip.position.copy(aroundPivot(hip.p)).add(rotated(weight));
      const offset=i?v(step.rightX,step.rightY,step.rightZ):v(step.leftX,step.leftY,step.leftZ);
      if(!i)offset.y+=.75*Math.sin(Math.PI*turn)**2;
      foot.position.copy(aroundPivot(foot.p.clone().add(stance).add(offset)));
      foot.rotation.copy(spin).multiply(foot.q);
      toe.position.copy(foot.position).add(rotated(toe.p.clone().sub(foot.p)));
      toe.rotation.copy(spin).multiply(toe.q);
      const line=foot.position.clone().sub(hip.position);
      const d=line.length(),a=thigh.length(),b=shin.length();line.normalize();
      const along=(a*a-b*b+d*d)/(2*d);
      const forward=rotated(v(i?-.10:.10,0,1));
      forward.addScaledVector(line,-forward.dot(line)).normalize();
      knee.position.copy(hip.position).addScaledVector(line,along)
        .addScaledVector(forward,Math.sqrt(Math.max(0,a*a-along*along)));
      const aim=(bind,from,to)=>quat().setFromUnitVectors(rotated(bind).normalize(),to.clone().sub(from).normalize()).multiply(spin);
      const thighTurn=aim(thigh,hip.position,knee.position);
      hip.rotation.copy(thighTurn).multiply(hip.q);
      knee.rotation.copy(aim(shin,knee.position,foot.position)).multiply(knee.q);
      for(const joint of [hip,knee,foot,toe])write(joint,frame);
      for(const joint of cloth){
        const influence=.52*T.MathUtils.smoothstep(hip.p.y-joint.p.y,0,4.5);
        const clothTurn=spin.clone().slerp(thighTurn,influence);
        joint.position.copy(joint.p).sub(hip.p).applyQuaternion(clothTurn).add(hip.position);
        joint.rotation.copy(clothTurn).multiply(joint.q);
        write(joint,frame);
      }
    }
  }
}

// The mixer interpolates the pelvis along a chord between baked turn samples.
// Correct the small in-between displacement around the planted ball of the foot.
export function pivotContact(actor) {
  const toe=actor.root.getObjectByName('bip001_r_toe0');
  const target=actor.root.worldToLocal(toe.getWorldPosition(new THREE.Vector3()));
  target.add(new THREE.Vector3(-.50,0,-.22));
  const actual=new THREE.Vector3();
  return time=>{
    if(time<23.82 || time>24.47)return;
    actor.root.worldToLocal(toe.getWorldPosition(actual));
    actual.subVectors(target,actual).applyQuaternion(actor.root.quaternion);
    actor.root.position.add(actual);
  };
}
