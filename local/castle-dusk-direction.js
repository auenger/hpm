import {footwork} from './castle-dusk-footwork.js';

// Local stage coordinates. Each setup stays on its tripod until the next cut.
// Each mark is [performer, x, z]. Lens cues are [seconds into the shot, vertical FOV].
const shots = [
  {at:0, eye:[0,15.3,23], pitch:-1, yaw:0, lens:[[0,17.5],[2.6,16.8]], marks:[[0,-3,-2],[1,3,-2],[2,0,-6]]},
  {at:2.8, eye:[0,13,25], pitch:-5, yaw:0, lens:[[0,26],[.96,36]], marks:[[0,-3.7,-2],[1,3.6,-2],[2,0,-6]]},
  {at:4.83, eye:[-2,15.0,22], pitch:-3, yaw:0, lens:[[0,31],[.71,27]], marks:[[2,-2,-3],[0,-9,0],[1,5,0]]},
  {at:5.6, eye:[3,13.2,24], pitch:-5, yaw:0, lens:[[0,30],[1.24,35]], marks:[[1,3,-2],[0,-1,-6],[2,3,-12]]},
  {at:7.13, eye:[-3,12.8,30], pitch:-4, yaw:0, lens:[[0,35],[1.5,29]], marks:[[1,-11,-4],[2,4,-3],[3,-4,-7]]},
  {at:9.05, eye:[3.8,13.3,23], pitch:-5, yaw:0, lens:[[0,29],[.94,26]], marks:[[1,4,-2],[0,.5,-11],[2,4,-18]]},
  {at:10.23, eye:[0,13.1,28], pitch:-3, yaw:0, lens:[[0,25],[1.54,40],[2.4,40],[3.48,33]], marks:[[2,0,-3],[1,7,-6],[3,-7,-6]]},
  {at:13.85, eye:[-2,13.2,28], pitch:-4, yaw:0, lens:[[0,36],[1.4,31],[2.34,31],[3.84,26]], marks:[[0,-2,-2],[2,5,-6],[3,-9,-4]]},
  {at:17.79, eye:[3.7,15.6,21], pitch:-2, yaw:0, lens:[[0,24],[1.2,20]], marks:[[1,4,-2]]},
  {at:19.45, eye:[1.7,15.1,24], pitch:-3, yaw:-3, lens:[[0,25],[1.39,22]], marks:[[1,4,-2],[4,.4,-9]]},
  {at:21.25, eye:[-1,15.7,23], pitch:-2, yaw:0, lens:[[0,24],[.72,20],[1.97,18.5]], marks:[[2,-1,-2]]},
  {at:23.47, eye:[0,14.2,25], pitch:-3, yaw:0, lens:[[0,35],[1.27,28],[1.97,28]], marks:[[0,0,-2]]},
  {at:25.55, eye:[0,13.1,32], pitch:-4, yaw:0, lens:[[0,40],[.66,42],[1.32,42],[3.19,30],[4.55,30]], marks:[[0,0,-2],[1,5,-5],[2,-5,-6],[3,-11,-9],[4,11,-10]]}
];

export function stageDirection(layout, meta, castSize) {
  const stride=6+castSize*3;
  const setups=shots.map((shot,i)=>{
    const end=shots[i+1]?.at??meta.frames/meta.fps;
    const middle=Math.floor((shot.at+end)*meta.fps/2);
    return {...shot,facing:layout[middle*stride+3],performers:new Map(shot.marks.map(([id,x,z])=>[id,[x,z]]))};
  });
  return (camera,dancers,time)=>{
    let index=setups.length-1;
    while(index>0 && time<setups[index].at)index--;
    const shot=setups[index],t=time-shot.at,keys=shot.lens;
    let zoom=keys[0][1];
    for(let i=1;i<keys.length;i++){
      const [start,from]=keys[i-1],[end,to]=keys[i];
      const u=THREE.MathUtils.smootherstep(t,start,end);
      zoom=THREE.MathUtils.lerp(from,to,u);
      if(t<end)break;
    }
    camera.position.fromArray(shot.eye);
    camera.rotation.set(shot.pitch*Math.PI/180,shot.yaw*Math.PI/180,0,'YXZ');
    camera.fov=zoom;
    camera.updateProjectionMatrix();
    dancers.forEach(({actor,shadow},id)=>{
      const mark=shot.performers.get(id);
      actor.root.visible=shadow.visible=Boolean(mark);
      if(!mark)return;
      const step=footwork(time,id),cos=Math.cos(shot.facing),sin=Math.sin(shot.facing);
      actor.root.position.set(mark[0]+cos*step.x+sin*step.z,0,mark[1]-sin*step.x+cos*step.z);
      actor.root.rotation.y=shot.facing;
      shadow.position.copy(actor.root.position);shadow.position.y=.025;
    });
  };
}
