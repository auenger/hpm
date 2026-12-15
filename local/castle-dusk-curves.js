import {plantLowerBody} from './castle-dusk-footwork.js';
import {danceClip} from './tracked-dance.js';

// Pose accents keep their original frame when the surrounding motion is softened.
const accents=[0,2.75,3.62,4.51,7.77,10.81,12.98,16.05,19.68,21.87,22.94,24.15,24.75,26.25,28.85];

export function performanceClip(meta,buffer,performer,actor) {
  const raw=new Float32Array(buffer);
  const {frames,bones,fps}=meta, stride=bones.length*7;
  if(raw.length!==frames*stride)throw Error('动作帧数据不完整');
  const pins=[...new Set([...accents.map(t=>Math.round(t*fps)),frames-1])];
  // The original camera pointed at the sky here. Bridge those unobserved
  // poses before showing the performers continuously from the fixed setups.
  const bridges=([[[24.85,25.53]],[[21.02,21.33]],[[21.10,21.74]],[],[]])[performer];
  const selected=new Set(pins);
  for(let f=0;f<frames;f+=3)selected.add(f);
  for(const [start,end] of [[18.3,19.7],[21.7,23.4],[23.8,24.5],[25.7,26.1],[28.45,28.85]]){
    for(let f=Math.round(start*fps);f<=Math.round(end*fps);f+=2)selected.add(f);
  }
  for(const [from,to] of bridges){
    const start=Math.round(from*fps),end=Math.round(to*fps);
    for(let f=start+1;f<end;f++)selected.delete(f);
    selected.add(start);selected.add(end);
  }
  const knots=[...selected].sort((a,b)=>a-b),count=knots.length;
  const refinedFrames=2*frames-1,refined=new Float32Array(refinedFrames*stride);
  const freedom=knots.map(f=>Math.min(1,...pins.map(p=>Math.abs(f-p)/3)));
  bones.forEach((bone,index)=>{
    const offset=index*7;
    // The tracked elbow, wrist and fingers describe one pose at the same instant.
    const contact=/thigh|calf|foot|toe/.test(bone);
    const knotsData=new Float64Array(count*7), slopes=new Float64Array(count*7);
    for(let i=0;i<count;i++){
      const f=knots[i], band=contact ? .95 : .85;
      const at=i*7;
      // Use the incoming floral solo pose on the cut out of the previous solo.
      let sampleFrame=performer===2 && f>=Math.round(21.1*fps) && f<=Math.round(21.74*fps)
        ? Math.round(21.74*fps) : f;
      if(performer===1 && f===Math.round(21.33*fps))sampleFrame=Math.round(21.02*fps);
      if(!freedom[i] || sampleFrame!==f){
        knotsData.set(raw.subarray(sampleFrame*stride+offset,sampleFrame*stride+offset+7),at);
      }else{
        let sum=0;
        for(let k=Math.max(0,f-4);k<=Math.min(frames-1,f+4);k++){
          const weight=Math.exp(-.5*((k-f)/band)**2);
          const src=k*stride+offset;
          let dot=0;
          for(let j=3;j<7;j++)dot+=raw[f*stride+offset+j]*raw[src+j];
          for(let j=0;j<7;j++)knotsData[at+j]+=raw[src+j]*weight*(j>=3&&dot<0?-1:1);
          sum+=weight;
        }
        for(let j=0;j<7;j++)knotsData[at+j]/=sum;
      }
      const norm=Math.hypot(...knotsData.subarray(at+3,at+7));
      let dot=0;
      if(i)for(let j=3;j<7;j++)dot+=knotsData[at+j]*knotsData[at+j-7];
      for(let j=3;j<7;j++)knotsData[at+j]*=(dot<0?-1:1)/norm;
    }
    for(let i=1;i<count-1;i++){
      const prev=knots[i]-knots[i-1], next=knots[i+1]-knots[i];
      if(prev>5 || next>5)continue;
      for(let j=0;j<7;j++){
        const at=i*7+j,left=(knotsData[at]-knotsData[at-7])/prev,right=(knotsData[at+7]-knotsData[at])/next;
        // Use shape-preserving tangents for positions, including planted ankles.
        if(j<3)slopes[at]=left*right>0 ? 2*left*right/(left+right) : 0;
        else slopes[at]=(next*left+prev*right)/(prev+next);
      }
      // Quaternion derivatives must be tangent to the unit sphere.
      let radial=0;
      for(let j=3;j<7;j++)radial+=slopes[i*7+j]*knotsData[i*7+j];
      for(let j=3;j<7;j++)slopes[i*7+j]-=radial*knotsData[i*7+j];
    }
    let segment=0;
    for(let f=0;f<refinedFrames;f++){
      const t=f/2;
      while(segment+2<count && t>knots[segment+1])segment++;
      const dt=knots[segment+1]-knots[segment],u=(t-knots[segment])/dt;
      const blend=u*u*(3-2*u), outgoing=dt*u*(1-u)**2, incoming=dt*u*u*(u-1);
      const dest=f*stride+offset;
      for(let j=0;j<7;j++){
        const k=segment*7+j;
        refined[dest+j]=(1-blend)*knotsData[k]+blend*knotsData[k+7]+outgoing*slopes[k]+incoming*slopes[k+7];
      }
      const length=Math.hypot(refined[dest+3],refined[dest+4],refined[dest+5],refined[dest+6]);
      for(let j=3;j<7;j++)refined[dest+j]/=length;
    }
  });
  const refinedMeta={...meta,frames:refinedFrames,fps:fps*2};
  plantLowerBody(refinedMeta,refined,actor,performer);
  return danceClip(refinedMeta,refined.buffer,'接力舞 '+performer);
}
