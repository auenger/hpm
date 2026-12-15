const T=THREE;
export function danceClip(meta,buffer,label){
  const data=new Float32Array(buffer),times=Float32Array.from({length:meta.frames},(_,i)=>i/meta.fps);
  if(data.length!==meta.frames*meta.bones.length*7)throw Error('动作帧数据不完整');
  const tracks=[];
  meta.bones.forEach((name,bone)=>{
    const p=new Float32Array(meta.frames*3),q=new Float32Array(meta.frames*4);
    for(let i=0;i<meta.frames;i++){
      const start=(i*meta.bones.length+bone)*7;
      p.set(data.subarray(start,start+3),i*3);q.set(data.subarray(start+3,start+7),i*4);
    }
    tracks.push(new T.VectorKeyframeTrack(name+'.position',times,p),new T.QuaternionKeyframeTrack(name+'.quaternion',times,q));
  });
  return new T.AnimationClip(label,meta.frames/meta.fps,tracks);
}
