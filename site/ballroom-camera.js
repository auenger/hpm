// Converted native NTRK samples: local position and camera XYZW quaternion, in seconds.
(function(scope){
 'use strict';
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
 scope.BallroomCamera={sample}
})(globalThis);
