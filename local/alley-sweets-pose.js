import {impactTime} from './alley-sweets-eyes.js';
// Arm bones in this player rig are siblings under "upper". Solve the elbow and wrist
// together in that space and carry each finger and sleeve with its driving segment.
const T=THREE, v=(x,y,z)=>new T.Vector3(x,y,z);
const smooth=(t,a,b)=>T.MathUtils.smootherstep(t,a,b);

export function streetPerformance(actor){
  const bone=n=>actor.rig.get(n)[0], upper=bone('upper'), head=bone('bip001_head');
  const chestHeight=upper.getWorldPosition(v()).y;
  const upperRest=upper.quaternion.clone(), headRest=head.quaternion.clone();
  const upperParent=upper.parent.getWorldQuaternion(new T.Quaternion());
  const neck=bone('bip001_neck'),neckRest=neck.quaternion.clone();
  const faceParts=[['mouth',0,-.063,.012],['lips_bone_005',0,-.045,.012],['lips_bone_002',0,.047,.016],
    ['lmouth_bone',.064,.027,.008],['rmouth_bone',-.064,.027,.008],['leyebrow_bone_001',0,.09,0],['reyebrow_bone_001',0,.09,0],
    ['leyebrow_bone_002',0,-.085,0],['reyebrow_bone_002',0,-.085,0],
    ['e_lbone_001',0,-.19,.015],['e_rbone_001',0,-.19,.015],['e_lbone_002',0,.07,.01],['e_rbone_002',0,.07,.01]].map(([name,x,y,z])=>{
    const b=bone(name);return {b,name,rest:b.position.clone(),delta:v(x,y,z).applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert())};
  });
  const arms=['l','r'].map((side,i)=>{
    const get=s=>bone('bip001_'+side+'_'+s);
    const arm=get('upperarm'),elbow=get('forearm'),hand=get('hand');
    const rest=b=>({b,p:b.position.clone(),q:b.quaternion.clone()});
    return {side,sign:i?-1:1,arm:rest(arm),elbow:rest(elbow),hand:rest(hand),
      fingers:[...actor.rig].filter(([n])=>n.startsWith('bip001_'+side+'_finger')).map(([,pair])=>rest(pair[0])),
      sleeves:[...actor.rig].filter(([n])=>n.startsWith('bone_'+side+'_sleeves')).map(([,pair])=>rest(pair[0]))};
  });
  const swivel=new T.Quaternion(), tilt=new T.Quaternion(),headTurn=new T.Quaternion(),delta=v(),to=v(),bend=v(),el=v(),handPos=v(),elQuat=new T.Quaternion(),armQuat=new T.Quaternion(),handQuat=new T.Quaternion();
  // Pair the finger direction with the index-to-little-finger span so the
  // glove has an anatomical palm orientation even when the elbow is bent.
  const glove=arms[0],finger=n=>glove.fingers.find(f=>f.b.name==='bip001_l_finger'+n).p;
  const palmAxis=finger(1).clone().sub(glove.hand.p).normalize();
  const span=finger(1).clone().sub(finger(2)).normalize();
  const hatHand=new T.Quaternion(),twist=new T.Quaternion(),across=v(),goal=v(),cross=v();
  return (t,frame,left,right,recoil)=>{
    const [,,,yaw,pitch,roll,mouth,smile,blink,brow]=frame;
    const age=t-impactTime, wince=smooth(age,-.055,.095)*(1-smooth(age,.15,.51));
    const hurt=smooth(age,.05,.62);
    const offer=smooth(t,4.07,4.55)*(1-smooth(t,4.79,5.2));
    const ear=smooth(age,.12,.85),rub=Math.max(0,age-.85)*1.9;
    const lean=.31*left-.19*right+.19*recoil+.028*roll;
    const bite=smooth(t,1.02,1.71)*(1-smooth(t,1.96,2.31));
    const follow=1-smooth(t,3.75,4.32);
    const bodyYaw=T.MathUtils.lerp(yaw*.36,-.23*left+.17*right,follow);
    tilt.setFromEuler(new T.Euler(.24*left+.07*right+.18*recoil+.018*Math.sin(t*1.6),bodyYaw,lean,'YXZ'));
    upper.quaternion.copy(upperParent).invert().multiply(tilt).multiply(upperParent).multiply(upperRest);
    headTurn.setFromEuler(new T.Euler(pitch*.60-.09+.13*left+.17*wince+.045*hurt,
      T.MathUtils.lerp(yaw*.76,-.42*left+.28*right,follow),
      roll*.50*(1-follow)-.07*left+.04*right+.07*wince-.035*hurt,'YXZ'));
    head.quaternion.copy(headTurn).multiply(headRest);
    neck.quaternion.identity().slerp(headTurn,.42).multiply(neckRest);
    for(const f of faceParts){
      let w=Math.min(1.2,mouth*2.35)+hurt*.18+2.9*bite;
      if(f.name.startsWith('e_'))w=Math.min(1.1,blink*.84+wince+hurt*.09);
      else if(f.name.includes('brow'))w=f.name.endsWith('002')?hurt:Math.max(brow,1.48*hurt);
      else if(f.name.endsWith('mouth_bone'))w=smile*(1-hurt)-hurt*.48;
      f.b.position.copy(f.rest).addScaledVector(f.delta,w);
    }
    for(const a of arms){
      const {arm,elbow,hand,sign}=a;
      const raised=sign===1?ear:0, reach=sign===1?offer:0;
      handPos.set(sign*(1.94+.15*Math.sin(t*1.9)),9.03-chestHeight+.13*Math.cos(t*2),.84);
      if(sign===1){
        handPos.lerp(to.set(2.4,12.2-chestHeight,3.95),reach);
        // Follow the tilted hat rather than reaching for an empty fixed point.
        to.set(1.51+.045*Math.cos(rub),.97+.085*Math.sin(rub),.99+.035*Math.cos(rub)).applyQuaternion(headTurn).add(head.position);
        handPos.lerp(to,raised);
      }else{handPos.x-=left*.54;handPos.z+=1.23*left;}
      const upperAxis=elbow.p.clone().sub(arm.p),foreAxis=hand.p.clone().sub(elbow.p);
      const l=upperAxis.length(),r=foreAxis.length(),line=delta.copy(handPos).sub(arm.p);
      const d=T.MathUtils.clamp(line.length(),Math.abs(l-r)+.015,l+r-.012);line.normalize();
      handPos.copy(arm.p).addScaledVector(line,d);
      bend.set(sign*(1+.5*raised),-.65,.13-.2*reach).addScaledVector(line,-bend.dot(line)).normalize();
      const along=(l*l-r*r+d*d)/(2*d);
      el.copy(arm.p).addScaledVector(line,along).addScaledVector(bend,Math.sqrt(Math.max(0,l*l-along*along)));
      armQuat.setFromUnitVectors(upperAxis.normalize(),to.copy(el).sub(arm.p).normalize());
      elQuat.setFromUnitVectors(foreAxis.normalize(),to.copy(handPos).sub(el).normalize());
      arm.b.quaternion.copy(armQuat).multiply(arm.q);elbow.b.position.copy(el);elbow.b.quaternion.copy(elQuat).multiply(elbow.q);
      hand.b.position.copy(handPos);
      const palm=a.fingers.find(f=>f.b.name==='bip001_'+a.side+'_finger1').p.clone().sub(hand.p).normalize();
      const direction=v(sign*.10,-.97,.22).lerp(v(-.22,.26,.94),reach).normalize();
      handQuat.setFromUnitVectors(palm,direction);
      swivel.setFromAxisAngle(direction,sign*(.2+.52*raised));handQuat.premultiply(swivel);
      if(raised>0){
        const aim=to.set(-.14,.98,-.09).normalize().applyQuaternion(headTurn);
        hatHand.setFromUnitVectors(palmAxis,aim);
        across.copy(span).applyQuaternion(hatHand);
        across.addScaledVector(aim,-across.dot(aim)).normalize();
        goal.set(.72,0,-.69).applyQuaternion(headTurn);
        goal.addScaledVector(aim,-goal.dot(aim)).normalize();
        const angle=Math.atan2(cross.crossVectors(across,goal).dot(aim),across.dot(goal));
        hatHand.premultiply(swivel.setFromAxisAngle(aim,angle));
        handQuat.slerp(hatHand,raised);
        // Share roll with the forearm so the cuff turns as the palm meets the hat.
        const axis=to.copy(handPos).sub(el).normalize();
        twist.copy(elQuat).invert().premultiply(handQuat);
        const roll=2*Math.atan2(twist.x*axis.x+twist.y*axis.y+twist.z*axis.z,twist.w);
        swivel.setFromAxisAngle(axis,Math.atan2(Math.sin(roll),Math.cos(roll))*.5*raised);
        elQuat.premultiply(swivel);elbow.b.quaternion.copy(elQuat).multiply(elbow.q);
      }
      hand.b.quaternion.copy(handQuat).multiply(hand.q);
      for(const f of a.fingers){
        f.b.position.copy(f.p).sub(hand.p).applyQuaternion(handQuat).add(handPos);
        f.b.quaternion.copy(handQuat).multiply(f.q);
      }
      for(const s of a.sleeves){
        s.b.position.copy(s.p).sub(elbow.p).applyQuaternion(elQuat).add(el);
        s.b.quaternion.copy(elQuat).multiply(s.q);
      }
    }
  };
}

// Take the visible right hand from the game's player mesh, with its original skin UVs.
// Bake its grip once so it can travel with the photographer's sweet in camera space.
export function cameraHand(actor){
  let handMesh;
  actor.root.traverse(m=>{
    if(handMesh||!m.isSkinnedMesh||!m.name.startsWith('nvzhu004'))return;
    const g=m.geometry,indices=g.index,weights=g.attributes.skinWeight,joints=g.attributes.skinIndex;
    const ids=new Set(m.skeleton.bones.map((b,i)=>/^bip001_r_(hand|finger)/.test(b.name)?i:-1).filter(i=>i>=0));
    const inside=i=>[0,1,2,3].reduce((s,c)=>s+(ids.has(joints.array[i*4+c])?weights.array[i*4+c]:0),0)>.53;
    const pos=[],uv=[],verts=new Map(),tri=[],p=v(),mapped=v(),part=v();
    const wrist=actor.rig.get('bip001_r_hand')[0].getWorldPosition(v());
    const placement=new T.Euler(.10,-.39,2.65),wristTarget=v(-.42,-1.05,-.13),scale=.62;
    const orient=new T.Quaternion().setFromEuler(placement),inverse=orient.clone().invert(),bends=new Map();
    // Bring the thumb to the near side of the stick and wrap the index around the far side.
    const jointsAtGrip=[
      [[-.26,-.86,.07],[-.10,-.73,.11],[.02,-.66,.06]],
      [[-.04,-.92,-.13],[.10,-.73,-.10],[.04,-.68,.04]],
      [[-.13,-1.02,-.22],[.10,-.90,-.15],[.04,-.88,.03]]
    ];
    for(const [finger,targets] of jointsAtGrip.entries()){
      const kn='bip001_r_finger'+finger;
      const a=actor.rig.get(kn)[0].getWorldPosition(v()),b=actor.rig.get(kn+'1')[0].getWorldPosition(v());
      const bindDir=b.clone().sub(a).normalize().applyQuaternion(orient);
      for(let j=0;j<2;j++){
        const start=v(...targets[j]),dir=v(...targets[j+1]).sub(start).normalize();
        const rotation=new T.Quaternion().setFromUnitVectors(bindDir,dir).multiply(orient);
        bends.set(kn+(j?'1':''),{pivot:j?b:a,start,rotation});
      }
    }
    for(let k=0;k<indices.count;k+=3){
      const face=[indices.getX(k),indices.getX(k+1),indices.getX(k+2)];
      if(!face.every(inside))continue;
      for(const i of face){
        if(!verts.has(i)){
          p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld);
          mapped.set(0,0,0);
          for(let c=0;c<4;c++){
            const weight=weights.array[i*4+c];if(!weight)continue;
            const rule=bends.get(m.skeleton.bones[joints.array[i*4+c]].name);
            if(rule)part.copy(p).sub(rule.pivot).multiplyScalar(scale).applyQuaternion(rule.rotation).add(rule.start);
            else part.copy(p).sub(wrist).multiplyScalar(scale).applyQuaternion(orient).add(wristTarget);
            mapped.addScaledVector(part,weight);
          }
          mapped.sub(wristTarget).applyQuaternion(inverse).divideScalar(scale);
          verts.set(i,pos.length/3);pos.push(mapped.x,mapped.y,mapped.z);uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i));
        }
        tri.push(verts.get(i));
      }
    }
    if(!tri.length)return;
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(tri);geo.computeVertexNormals();
    handMesh=new T.Mesh(geo,m.material);
  });
  return handMesh;
}
