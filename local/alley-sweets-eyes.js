const T=THREE;
export const impactTime=3.48;

// Build both eye maps before playback so a seek across the impact swaps them
// immediately. The waterline and catchlights stay inside the native iris UV.
export async function wateryEyes(actor){
  const eyes=[],donors=new T.Group();let skin;
  actor.root.traverse(mesh=>{
    const role=mesh.userData.faceRole;
    if(role==='skin')skin=mesh;
    if(role!=='left'&&role!=='right')return;
    const donor=new T.Mesh(mesh.geometry,mesh.material.clone());
    donor.userData={faceRole:role,faceShader:mesh.userData.faceShader};
    donor.material.userData.appearanceBase=donor.material.map=mesh.material.userData.appearanceBase;
    donors.add(donor);eyes.push({mesh,donor,normal:mesh.material.map});
  });
  const choices=new Map(wearItems.filter(item=>['10542025','10532029'].includes(item.id)).map(item=>[item.s,item]));
  await applyNativeFaceAppearance(donors,choices,'female',new Map());
  for(const eye of eyes){
    const image=eye.donor.material.map.image,c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);ctx.scale(c.width,c.height);
    ctx.save();ctx.beginPath();ctx.arc(.5,.5,.245,0,Math.PI*2);ctx.clip();
    const tint=ctx.createRadialGradient(.50,.55,.040,.50,.50,.28);
    tint.addColorStop(0,'rgba(176,51,96,.25)');tint.addColorStop(.77,'rgba(247,87,145,.48)');tint.addColorStop(1,'rgba(129,42,77,.12)');
    ctx.fillStyle=tint;ctx.fillRect(.17,.17,.66,.66);
    ctx.strokeStyle='rgba(255,226,239,.9)';ctx.lineWidth=.015;ctx.beginPath();
    ctx.moveTo(.306,.572);ctx.bezierCurveTo(.364,.656,.55,.733,.688,.568);ctx.stroke();
    ctx.fillStyle='#fff6fc';ctx.beginPath();ctx.ellipse(.416,.410,.044,.060,-.48,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(.61,.555,.021,.028,0,0,Math.PI*2);ctx.fill();ctx.restore();
    eye.wet=canvasMap(c);eye.donor.material.map.dispose();eye.donor.material.dispose();
  }

  // Project the two short tear paths onto this face preset at bind pose.
  const head=actor.rig.get('bip001_head')[0],verts=[],g=skin.geometry,ids=g.index;
  for(let i=0;i<g.attributes.position.count;i++)verts.push(skin.boneTransform(i,new T.Vector3()).applyMatrix4(skin.matrixWorld));
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1)),hit=new T.Vector3();
  function surface(x,y){
    ray.origin.set(x,y,4);let z=-Infinity;
    for(let i=0;i<ids.count;i+=3){
      if(ray.intersectTriangle(verts[ids.getX(i)],verts[ids.getX(i+1)],verts[ids.getX(i+2)],false,hit))z=Math.max(z,hit.z);
    }
    return head.worldToLocal(new T.Vector3(x,y,(Number.isFinite(z)?z:1.24)+.022));
  }
  const drops=[-1,1].map(sign=>{
    const bead=new T.Mesh(new T.SphereGeometry(1,14,12),new T.MeshPhongMaterial({color:0xb9d7eb,emissive:0x292235,specular:0xffffff,shininess:105,transparent:true,opacity:.62,depthWrite:false}));
    // Narrow the top of the bead where it clings to the lower lid.
    const surfacePoints=bead.geometry.attributes.position;
    for(let i=0;i<surfacePoints.count;i++){
      const y=surfacePoints.getY(i),taper=1-.58*Math.max(0,y);
      surfacePoints.setXYZ(i,surfacePoints.getX(i)*taper,y,surfacePoints.getZ(i)*taper);
    }
    bead.geometry.computeVertexNormals();
    const group=new T.Group();group.add(bead);head.add(group);
    return {group,bead,points:[0,.5,1].map(k=>surface(sign*(.57+.025*k),15.93-.24*k)),sign};
  });
  return time=>{
    const age=time-impactTime,wet=age>=0;
    for(const eye of eyes)eye.mesh.material.map=wet?eye.wet:eye.normal;
    for(const {group,bead,points,sign} of drops){
      const ageSide=age-(sign>0?.72:.42),amount=T.MathUtils.smootherstep(ageSide,0,1.02);
      group.visible=amount>0;if(!group.visible)continue;
      const d=T.MathUtils.smootherstep(ageSide,.5,3.1)*(sign>0?.74:1)*2,i=Math.min(1,Math.floor(d));
      group.position.copy(points[i]).lerp(points[i+1],d-i);
      bead.scale.set(.044*amount,(.049+.069*Math.min(1,d))*amount,.041*amount);
    }
  };
}
