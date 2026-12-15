// Architecture is fixed. Bake its directional shadow once, outside the rider's
// render loop, and reserve a small live shadow map for nearby moving meshes.
export async function castleLighting(scene, renderer, time, data, base, place, spawn) {
  const T = THREE;
  const night = time === 'night', dusk = time === 'dusk', dawn = time === 'dawn';
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = night ? 1.08 : dusk ? .96 : .98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const direction = new T.Vector3(...(night ? [.43,.53,.89] : dusk ? [-.27,.32,.91] : dawn ? [.94,.42,.16] : [-.97,.76,.08])).normalize();
  const color = night ? 0xa3caff : dusk ? 0xffb66c : dawn ? 0xffd3ab : 0xffe4be;
  let wide, near, local;
  if (place) {
    local = SceneLighting.create(scene,renderer);
    local.configure(place,null,65);
  } else {
    scene.add(new T.HemisphereLight(night ? 0xb8d0ff : dusk ? 0xd4d4e3 : 0xdfedff,
      night ? 0x4d556f : dusk ? 0x736578 : 0x898376, night ? .46 : dusk ? .44 : .56));
    wide = directional(night ? .95 : dusk ? 2.35 : 2.05,new T.Vector3(250,470,450),4600,2450,
      Math.min(2048,renderer.capabilities.maxTextureSize));
    wide.shadow.autoUpdate = false;
    near = directional(night ? .43 : .68,new T.Vector3(),198,75,1024);
  }
  function directional(intensity, center, distance, extent, resolution) {
    const light = new T.DirectionalLight(color,intensity);
    light.target.position.copy(center);
    light.position.copy(center).addScaledVector(direction,distance);
    light.castShadow = true;
    Object.assign(light.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:2*distance});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.mapSize.set(resolution,resolution);
    light.shadow.bias = -.00015;
    light.shadow.normalBias = extent/900;
    scene.add(light,light.target);
    return light;
  }
  let reflection;
  if (data.probe.length) {
    const cube = await new T.CubeTextureLoader().loadAsync(data.probe.map(file=>base+file));
    cube.encoding = T.sRGBEncoding;
    const generator = new T.PMREMGenerator(renderer);
    reflection = generator.fromCubemap(cube).texture;
    cube.dispose(); generator.dispose();
    if (place) scene.environment = reflection;
  }
  const lamps = night || place || dusk ? data.lamps.map(lamp=>({...lamp,point:new T.Vector3(...lamp.position)})) : [];
  const pool = Array.from({length:Math.min(4,lamps.length)},()=>{
    const light = new T.PointLight(0xffffff,0,1,2); scene.add(light); return light;
  });
  const sampled = new T.Vector3(Infinity,Infinity,Infinity);
  function update(focus) {
    if (local) local.focus(focus);
    else {near.target.position.copy(focus);near.position.copy(focus).addScaledVector(direction,198);}
    if (!pool.length || sampled.distanceToSquared(focus)<16) return;
    sampled.copy(focus);
    for (const lamp of lamps) lamp.distanceSq = lamp.point.distanceToSquared(focus);
    lamps.sort((a,b)=>a.distanceSq-b.distanceSq);
    pool.forEach((light,index)=>{
      const lamp = lamps[index];
      light.position.copy(lamp.point);
      light.color.fromArray(lamp.color).convertSRGBToLinear();
      light.distance = lamp.distance;
      const fade = 1 - T.MathUtils.smoothstep(Math.sqrt(lamp.distanceSq),lamp.distance*1.5,lamp.distance*4);
      light.intensity = Math.min(lamp.intensity*.65,4)*fade;
    });
  }
  if (place) update(new T.Vector3(...spawn));
  return {
    waterReflection:reflection, update,
    bake(camera) { if (wide) wide.shadow.needsUpdate = true; renderer.render(scene,camera); },
    followRider(value) { if (near) near.castShadow = value; },
  };
}
