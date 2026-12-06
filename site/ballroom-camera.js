// Converted native NTRK samples: local position and camera XYZW quaternion, in seconds.
(function(scope){
 'use strict';
 function decodeNative(buffer,song){
  const data=new DataView(buffer);
  if(data.byteLength<56||data.getUint32(0)!==0x4e54524b)throw Error('舞曲镜头文件格式异常');
  const count=data.getUint16(48,true);
  // The NTRK time array is followed by a six-byte channel header, then XYZ and XYZW arrays.
  const positions=56+count*4,rotations=positions+count*12;
  if(count<2||data.byteLength<rotations+count*16)throw Error('舞曲镜头数据不完整');
  const yaw=THREE.MathUtils.degToRad(song.source.cameraRotation),upAxis=new THREE.Vector3(0,1,0);
  const eye=new THREE.Vector3(),forward=new THREE.Vector3(),up=new THREE.Vector3(),zero=new THREE.Vector3();
  const rotation=new THREE.Quaternion(),basis=new THREE.Matrix4();
  function toStage(v){v.applyAxisAngle(upAxis,yaw);v.x=-v.x;return v}
  const frames=Array.from({length:count},(_,i)=>{
   const p=positions+i*12,q=rotations+i*16;
   toStage(eye.set(data.getFloat32(p,true),data.getFloat32(p+4,true),data.getFloat32(p+8,true)));
   rotation.set(data.getFloat32(q,true),data.getFloat32(q+4,true),data.getFloat32(q+8,true),data.getFloat32(q+12,true)).normalize();
   // Native cameras look along -Y with +Z up. Three.js looks along -Z with +Y up.
   toStage(forward.set(0,-1,0).applyQuaternion(rotation));
   toStage(up.set(0,0,1).applyQuaternion(rotation));
   rotation.setFromRotationMatrix(basis.lookAt(zero,forward,up));
   return [data.getFloat32(50+4*i,true)/1000,eye.x,eye.y,eye.z,rotation.x,rotation.y,rotation.z,rotation.w]
  });
  return {frames,duration:frames[count-1][0],offset:song.offset,fov:song.source.cameraFov}
 }
 function sample(track,time,origin,aspect=16/9){
  const frames=track.frames,t=Math.max(0,Math.min(track.duration,time+(track.offset||0)));
  let low=0,high=frames.length-1;
  while(low+1<high){const mid=(low+high)>>1;if(frames[mid][0]<=t)low=mid;else high=mid}
  const a=frames[low],b=frames[high],mix=Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0]||1)));
  const position=new THREE.Vector3().fromArray(a,1).lerp(new THREE.Vector3().fromArray(b,1),mix).add(new THREE.Vector3().fromArray(origin));
  const quaternion=new THREE.Quaternion().fromArray(a,4).slerp(new THREE.Quaternion().fromArray(b,4),mix).normalize();
  // Keep the original landscape framing; widen the vertical field for narrow screens.
  const fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(track.fov)/2)*Math.max(1,(16/9)/aspect)));
  return {position,quaternion,fov:Math.min(100,fov)}
 }
 scope.BallroomCamera={sample,decodeNative}
})(globalThis);
