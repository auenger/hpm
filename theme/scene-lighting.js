// Each active scene owns one shadow map. Keep it close to the playable area
// so small character and furniture silhouettes survive even in large worlds.
window.SceneLighting = (() => {
 const T = THREE;
 const palettes = {
  day:        [0xdeedff,0x978774,0xffe0ac,0xd2e6ff,.70,1.45],
  snow:       [0xe3ecff,0xabc0ca,0xffecd3,0xbfd7ff,.86,1.18],
  night:      [0xacc7ee,0x66566d,0xc5d6ff,0xffba7e,.65,1.06],
  sunset:     [0xf4d5bb,0x766475,0xffb56d,0xb9cafa,.68,1.44],
  underwater: [0xadede9,0x516d83,0xbff8ee,0x96bdff,.78,1.16],
  indoor:     [0xefe3cb,0x8b746c,0xffdbac,0xc4cfe8,.76,1.20],
  vault:      [0xe6cdb1,0x75625e,0xffce82,0xb9c9dc,.67,1.30],
  ministry:   [0xc1d9d7,0x637168,0xe7d6b5,0xaac9d6,.70,1.26]
 };
 const presets = {bank:'vault',street:'sunset',village:'day',wuhui_xingkong:'night',
  'moonlit-courtyard':'night','celestial-assembly':'night',heqipaqi:'vault',lawenkelao:'night',silaitelin:'ministry'};
 function mark(root, architecture=false) {
  root.traverse(o=>{
   if (!o.isMesh) return;
   const materials=[].concat(o.material||[]);
   const solid=materials.some(m=>!m.isMeshBasicMaterial&&!m.isShaderMaterial&&(!m.transparent||m.alphaTest>0));
   if (!solid) return;
   o.receiveShadow=true;
   const name=[o.name,o.parent?.name,o.userData.source].join(' ');
   o.castShadow=!architecture||!/sky|beijing|ceiling|tianhua|roof|(?:^|_)ding(?:_|\d|$)|dome|shell|qiang|wall|water|shuimian|ground|dimian|dibiao|diban/i.test(name);
  });
 }
 function create(scene,renderer) {
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const hemi=new T.HemisphereLight(),key=new T.DirectionalLight(),rim=new T.DirectionalLight();
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00035;
  scene.add(hemi,key,key.target,rim,rim.target);
  const direction=new T.Vector3();
  let span=54;
  function focus(point) {
   key.target.position.copy(point);rim.target.position.copy(point);
   key.position.copy(point).addScaledVector(direction,span*2.5);
   rim.position.copy(point);rim.position.x+=span;rim.position.y+=span*.6;rim.position.z+=span;
  }
  function configure(room,root,extent=54) {
   const name=room.theme?.sky||presets[room.theme]||presets[room.id]||room.sky||'indoor';
   const [sky,ground,sun,edge,ambient,power]=palettes[name]||palettes.indoor;
   hemi.color.setHex(sky);hemi.groundColor.setHex(ground);hemi.intensity=ambient;
   key.color.setHex(sun);key.intensity=power;rim.color.setHex(edge);rim.intensity=.35;
   renderer.toneMappingExposure=name==='night'?1.06:1;
   direction.set(-.8,name==='sunset'?.5:1.35,-.6).normalize();
   span=extent;Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.5,far:6*span});
   key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=span*.0012;
   focus(new T.Vector3().fromArray(room.origin||[0,0,0]));
   if(root)mark(root,true);
  }
  configure({});
  return {configure,focus};
 }
 return {create,mark};
})();
