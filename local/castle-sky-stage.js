import {nightSkyGroups,terrainLight} from './castle-sky-groups.mjs';
// The floor is in choreography coordinates. The night castle retains its SCN
// placements inside a single translated and scaled backdrop.
const T=THREE;
const deckScale=.68;
const outline=[[-55,-61],[55,-61],[65,-51],[65,51],[55,61],[-55,61],[-65,51],[-65,-51]];

export function glassDeck(root){
 const corners=outline.map(([x,z])=>new T.Vector3(x,0,z));
 const faceVertices=[];
 corners.forEach((a,i)=>{faceVertices.push(0,0,0,...corners[(i+1)%corners.length].toArray(),...a.toArray())});
 const surface=new T.BufferGeometry();
 surface.setAttribute('position',new T.Float32BufferAttribute(faceVertices,3));
 const uniforms={clock:{value:0},lead:{value:new T.Vector2()},follow:{value:new T.Vector2()}};
 const glass=new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,extensions:{derivatives:true},
  vertexShader:`varying vec2 floorPoint;
   void main(){floorPoint=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec2 floorPoint;
   uniform float clock;
   uniform vec2 lead,follow;
   void main(){
    vec2 p=floorPoint/5.5;
    vec2 cell=floor(p),center=(cell+0.5)*5.5;
    vec2 local=abs(fract(p)-0.5);
    float edge=0.5-max(local.x,local.y);
    float aa=max(fwidth(edge),0.002);
    float pane=smoothstep(0.025-aa,0.025+aa,edge);
    float bevel=1.0-smoothstep(0.032,0.075+aa,edge);
    vec2 pattern=abs(mod(cell+vec2(4.0,2.0),10.0)-4.5);
    float band=max(pattern.x,pattern.y);
    vec3 cyan=vec3(0.004,0.38,1.0),pink=vec3(0.88,0.009,0.52),gold=vec3(1.0,0.47,0.012);
    float seed=fract(sin(dot(cell,vec2(31.41,17.12)))*18751.31);
    vec3 tint=mix(cyan,vec3(0.10,0.19,0.73),seed*0.65);
    tint=mix(tint,pink,step(3.0,band));tint=mix(tint,gold,1.0-step(1.0,band));
    float wave=0.5+0.5*cos(length(center)*0.12-clock*1.15);
    float stepLight=max(exp(-0.013*dot(center-lead,center-lead)),exp(-0.013*dot(center-follow,center-follow)));
    float sheen=0.5+0.5*cos(p.x*0.23+p.y*0.36-clock*0.18);
    vec3 color=tint*(0.5+0.35*wave+0.23*sheen+0.7*stepLight);
    color+=bevel*(0.17+0.3*wave)*mix(vec3(0.4,0.76,1.0),tint,0.5);
    float glint=exp(-56.0*abs(edge-0.062));
    float litSide=step(fract(p.x),1.0-fract(p.y));
    color+=glint*mix(tint,vec3(0.65,0.85,1.0),0.43)*(0.26+0.54*litSide);
    float island=1.0-step(4.0,band);
    float alpha=pane*(0.20+0.07*seed+0.11*wave+0.18*stepLight+0.15*glint);
    // Clear aisles separate the luminous square islands. A narrow trace in
    // the glass keeps the whole platform legible even above the dark lake.
    color=mix(vec3(0.035,0.02,0.14)+glint*vec3(0.10,0.17,0.32),color,island);
    alpha=mix(0.045+0.16*glint,alpha,island);
    // Each glass joint has its own phase. The narrow cross and soft centre
    // reach full brightness briefly, so adjacent buildings stay visible.
    vec2 joint=floor(p+0.5),d=abs(p-joint);
    float phase=fract(sin(dot(joint,vec2(17.13,73.83)))*3183.17);
    float cycle=fract(clock*(0.22+0.13*phase)+phase*13.0);
    float flash=smoothstep(0.84,0.94,cycle)*(1.0-smoothstep(0.94,1.0,cycle));
    vec2 width=max(fwidth(p),vec2(0.012));
    float star=max(exp(-d.x/(0.024+width.x*0.5)-d.y*7.0),
                   exp(-d.y/(0.024+width.y*0.5)-d.x*7.0));
    float sparkle=clamp((star*2.1+0.32*exp(-length(d)*13.0))*flash,0.0,1.0);
    color=mix(color,vec3(0.92,0.96,1.0),sparkle);
    alpha=mix(alpha,1.0,sparkle);
    gl_FragColor=vec4(color,alpha);
    #include <encodings_fragment>
   }`
 });
 const floor=new T.Mesh(surface,glass);floor.name='悬浮晶格';floor.renderOrder=-1;root.add(floor);
 const sides=[];
 corners.forEach((a,i)=>{
  const b=corners[(i+1)%corners.length];
  sides.push(a.x,0,a.z,b.x,0,b.z,b.x,-1.6,b.z,a.x,0,a.z,b.x,-1.6,b.z,a.x,-1.6,a.z);
  const direction=b.clone().sub(a);
  for(const [height,color,radius] of [[0,0xff84e0,.14],[-1.6,0x4edaff,.10]]){
   const rail=new T.Mesh(new T.CylinderGeometry(radius,radius,direction.length(),8),
    new T.MeshBasicMaterial({color,toneMapped:false}));
   rail.position.copy(a).lerp(b,.5);rail.position.y=height;
   rail.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.clone().normalize());root.add(rail)
  }
 });
 const sideGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(sides,3));
 root.add(new T.Mesh(sideGeo,new T.MeshBasicMaterial({color:0x834dcd,side:T.DoubleSide,transparent:true,opacity:.3,depthWrite:false})));
 // Four diffuse uplights mark the corners without putting posts in the dancers' path.
 for(const x of [-54,54])for(const z of [-51,51]){
  const mat=new T.ShaderMaterial({
   uniforms:{tint:{value:new T.Color(x*z>0?0x29cfff:0xf34acb)}},
   vertexShader:`varying float height; varying float facing;void main(){
    height=uv.y;vec4 mv=modelViewMatrix*vec4(position,1.0);
    facing=max(0.0,dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
    gl_Position=projectionMatrix*mv;}`,
   fragmentShader:`varying float height;varying float facing;uniform vec3 tint;
    void main(){float a=pow(facing,1.6)*exp(-5.0*height)*0.33;gl_FragColor=vec4(tint,a);
    #include <encodings_fragment>
    }`,
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide
  });
  const column=new T.Mesh(new T.CylinderGeometry(7.0,1.4,18,32,1,true),mat);
  column.position.set(x,9,z);root.add(column)
 }
 return (time,lead,follow)=>{
  uniforms.clock.value=time;
  uniforms.lead.value.set(lead.x/deckScale,lead.z/deckScale);
  uniforms.follow.value.set(follow.x/deckScale,follow.z/deckScale)
 }
}

// Use radial distance so orbiting the camera doesn't recolor the horizon.
// Standard Three.js fog is applied after output encoding in this renderer.
function landscapeFog(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
  #ifdef USE_FOG
   float rangeToEye = length(vViewPosition);
   float farSlope = smoothstep(420.0,1050.0,rangeToEye);
   float opticalDepth = fogDensity*rangeToEye;
   float mist = 1.0-exp(-opticalDepth*opticalDepth);
   vec3 haze = mix(fogColor,vec3(0.067,0.104,0.197),farSlope);
   gl_FragColor.rgb = mix(gl_FragColor.rgb,haze,mist*mix(1.0,0.68,farSlope));
  #endif
 `)
}

async function nightCastle(manifestUrl){
 const response=await fetch(manifestUrl);if(!response.ok)throw Error('城堡夜景资源读取失败');
 const data=await response.json(),base=new URL('.',response.url);
 const groups=nightSkyGroups(data);
 const textures=new T.TextureLoader();
 const loader=new T.GLTFLoader(),root=new T.Group(),castle=new T.Group();
 castle.scale.setScalar(.22);castle.rotation.y=Math.PI;
 castle.position.set(11,-268,-233);root.add(castle);
 // Keep the sky inside the dance camera's far plane, independent of the castle scale.
 let next=0;
 async function worker(){
  while(next<groups.length){
   const g=groups[next++],asset=await loader.loadAsync(new URL(g.file,base).href);
   const sky=g.name==='huogewozi_tiankonghezi';
   const light=terrainLight(g);
   const atlas=light&&await textures.loadAsync(new URL(light.image,base).href);
   if(atlas)atlas.flipY=false;
   const adjusted=new Set();
   asset.scene.traverse(mesh=>{
     if(!mesh.isMesh)return;
     const m=mesh.material;
     if(atlas&&mesh.geometry.attributes.uv2){
      // The SCN lightmap_base material uses linear baked RGB on the second UV set.
      // Several GLB primitives share the same attribute; transform it only once.
      const uv=mesh.geometry.attributes.uv2;
      if(!adjusted.has(uv)){
       for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*light.scale[0]+light.offset[0],uv.getY(i)*light.scale[1]+light.offset[1]);
       adjusted.add(uv)
      }
      m.lightMap=atlas;
      m.lightMapIntensity=.85;
      m.color.multiply(new T.Color(0xb7c8f5));
      m.onBeforeCompile=shader=>{
       // Preserve painted detail on the distant slopes without shifting hue.
       shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float ridge = smoothstep(420.0, 1050.0, length(vViewPosition));
        float rock = dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
        diffuseColor.rgb *= mix(1.0, clamp(0.55+rock*14.0,0.55,1.6),ridge);
       `);
       landscapeFog(shader);
       shader.uniforms.terrainGain={value:new T.Vector3(...light.gain)};
       shader.fragmentShader='uniform vec3 terrainGain;\n'+shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',T.ShaderChunk.lights_fragment_maps.replace(
         'irradiance += lightMapIrradiance;', 'irradiance += lightMapIrradiance * terrainGain;'))
      }
     }else if(sky){
      mesh.material=new T.MeshBasicMaterial({map:m.map,color:0x2e47ae,side:T.DoubleSide,depthWrite:false,toneMapped:false,fog:false});
      // Blend the cloud base into the same blue haze as the distant slopes.
      mesh.material.onBeforeCompile=shader=>{
       shader.vertexShader='varying float skyHeight;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        skyHeight=normalize((modelMatrix*vec4(transformed,1.0)).xyz-cameraPosition).y;
       `);
       shader.fragmentShader='varying float skyHeight;\n'+shader.fragmentShader.replace('#include <encodings_fragment>',`
        #include <encodings_fragment>
        float horizon=1.0-smoothstep(-0.18,0.06,skyHeight);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(0.115,0.16,0.25),0.72*horizon);
       `)
      };
      mesh.renderOrder=-100;m.dispose()
     }else if(g.name.endsWith('_boli')){
      m.emissive.setHex(0xffaf62);m.emissiveMap=m.map;m.emissiveIntensity=3.0;
      m.polygonOffset=true;m.polygonOffsetFactor=-1
     }else if(g.name.includes('shuimian')){
      m.color.setHex(0x183251);m.roughness=.4
     }else{
      if(m.isMeshStandardMaterial&&/^huogewozi_(tree_|shu0)/.test(g.name))m.onBeforeCompile=landscapeFog;
      m.color.multiply(new T.Color(0xa8ace8));if(m.emissiveMap)m.emissiveIntensity=1.8
     }
   });
   if(g.name.startsWith('huogewozi_shu0')&&g.matrices.length>1){
    asset.scene.updateMatrixWorld(true);
    asset.scene.traverse(mesh=>{
     if(!mesh.isMesh)return;
     const trees=new T.InstancedMesh(mesh.geometry,mesh.material,g.matrices.length);
     const transform=new T.Matrix4();
     g.matrices.forEach((values,i)=>trees.setMatrixAt(i,transform.fromArray(values).multiply(mesh.matrixWorld)));
     trees.name=g.name;trees.frustumCulled=false;castle.add(trees)
    });
    continue
   }
   for(const matrix of g.matrices){
    const model=g.matrices.length===1?asset.scene:asset.scene.clone();model.name=g.name;
    model.applyMatrix4(new T.Matrix4().fromArray(matrix));
    if(sky){model.scale.multiplyScalar(.059);model.position.set(0,-95,0);root.add(model)}
    else castle.add(model)
   }
  }
 }
 // Finish outstanding loads before disposing a partially constructed venue.
 const results=await Promise.allSettled(Array.from({length:5},worker));
 const failed=results.find(result=>result.status==='rejected');
 if(failed){disposeBallroomObject(root);throw failed.reason}
 const lake=new T.Mesh(new T.CircleGeometry(1020,96),new T.MeshBasicMaterial({color:0x15264d,side:T.DoubleSide}));
 lake.rotation.x=-Math.PI/2;lake.position.y=-283;root.add(lake);
 // Reuse the archived moon texture above the spires. Its alpha includes the halo.
 const moonMap=await new T.TextureLoader().loadAsync(new URL('42faec9384d467b6.png',base).href).catch(error=>{
  disposeBallroomObject(root);throw error
 });
 moonMap.encoding=T.sRGBEncoding;
 const moon=new T.Sprite(new T.SpriteMaterial({map:moonMap,color:0xd9e3ff,fog:false,depthWrite:false,toneMapped:false}));
 moon.position.set(-245,62,-525);moon.scale.set(82,82,1);moon.renderOrder=-4;root.add(moon);
 return root
}

export async function build(room){
 const root=await nightCastle(room.castleManifest);
 root.name=room.title;
 const deck=new T.Group();deck.scale.set(deckScale,1,deckScale);root.add(deck);
 root.userData.updateDanceFloor=glassDeck(deck);
 const rim=new T.PointLight(0x58caff,.72,95);rim.position.set(-31,15,-20);root.add(rim);
 const fill=new T.PointLight(0xf044a8,.66,95);fill.position.set(29,14,14);root.add(fill);
 return root
}
