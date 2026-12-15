export async function loadCastleModels({scene,loader,groups,base,place,time,lighting,onProgress}) {
  const night = time === 'night';
  THREE.Cache.enabled = true;
  const textures = new THREE.TextureLoader();
  const atlases = new Map(), solids = [], landscape = [], storyProps = [], waterNormals = new Set();
  let next = 0, loaded = 0, failed = 0;
  const meshes=new Map();
  async function loadGroups() {
    while (next < groups.length) {
      const group = groups[next++];
      try {
        if (!meshes.has(group.file)) meshes.set(group.file,loader.loadAsync(base+group.file));
        const source=(await meshes.get(group.file)).scene;
        const light = group.light;
        if (light && !atlases.has(light.image)) {
          atlases.set(light.image, textures.loadAsync(base + light.image).then(t => { t.flipY = false; return t; }));
        }
        const atlas = light && await atlases.get(light.image);
        const adjusted = new Set();
        source.traverse(part => {
          if (!part.isMesh) return;
          // Each SCN placement may use a different baked region of the same mesh.
          if (place) part = new THREE.Mesh(part.geometry,part.material.clone());
          if (place && /sky|tiankong/.test(group.name)) {
            part.material=new THREE.MeshBasicMaterial({map:part.material.map,side:THREE.DoubleSide,transparent:part.material.transparent,depthWrite:!part.material.transparent,fog:false,toneMapped:false});
          }
          if (!place && /^hgwzhp_/.test(group.name) && !/boli|ding|qizi|dibiao|deng/.test(group.name)) {
            part.material.color.multiplyScalar(time==='dusk'?.74:time==='dawn'?.80:.84);
          }
          if (!place && ['huogewozi_sky', 'huogewozi_tiankonghezi'].includes(group.name)) {
            part.material = new THREE.MeshBasicMaterial({map: part.material.map, side: THREE.DoubleSide, fog: false, toneMapped:false});
            if (!night) {
              // Blend the low sky into the same blue haze used for distant hills.
              part.material.onBeforeCompile = shader => {
                shader.uniforms.skyTint={value:new THREE.Vector3(...(time==='dawn'?[1.05,.83,.74]:[1,1,1]))};
                shader.uniforms.horizonColor={value:new THREE.Color(scene.fog.color)};
                shader.vertexShader = 'varying vec3 skyRay;\n' + shader.vertexShader.replace(
                  '#include <project_vertex>', '#include <project_vertex>\nskyRay = (inverseTransformDirection(mvPosition.xyz,viewMatrix));');
                shader.fragmentShader = 'uniform vec3 skyTint; uniform vec3 horizonColor; varying vec3 skyRay;\n' + shader.fragmentShader.replace(
                  '#include <map_fragment>', '#include <map_fragment>\nfloat haze = 1.0-smoothstep(-0.12,0.27,normalize(skyRay).y); diffuseColor.rgb = mix(diffuseColor.rgb*skyTint,horizonColor,0.72*haze);');
              };
            }
          }
          if (group.name==='hgwz_xiyang_sky'||group.name==='hgwz_xiyang_sun') {
            const sun=group.name.endsWith('_sun');
            part.material=new THREE.MeshBasicMaterial({map:part.material.map,side:THREE.DoubleSide,
              fog:false,toneMapped:false,transparent:sun,depthWrite:!sun});
          }
          if (!place && group.name === 'huogewozi_yueliang2') {
            part.material.fog = false; part.material.toneMapped = false;
          }
          if (group.name.includes('shuimian')) {
            part.material.envMap = lighting.waterReflection;
            part.material.envMapIntensity = night ? .70 : 1.65;
            if (night) part.material.color.setRGB(.005,.014,.022);
            if (part.material.normalMap) waterNormals.add(part.material.normalMap);
            part.material.roughness = .24;
          }
          if (!place && part.material.emissiveMap) part.material.emissiveIntensity = night ? 2.7 : .06;
          if (night && group.name.endsWith('_boli') && !part.material.emissiveMap) {
            part.material.emissive.setHex(0xffad51);
            part.material.emissiveMap = part.material.map;
            part.material.emissiveIntensity = 4.2;
            part.material.polygonOffset = true; part.material.polygonOffsetFactor = -1;
          }
          const geometry = place && atlas ? part.geometry.clone() : part.geometry;
          if (!geometry.attributes.normal) geometry.computeVertexNormals();
          const uv = geometry.attributes.uv2;
          if (atlas && uv && !part.material.isMeshBasicMaterial) {
            if (!adjusted.has(uv)) {
              for (let i=0; i<uv.count; i++) uv.setXY(i, uv.getX(i)*light.scale[0]+light.offset[0], uv.getY(i)*light.scale[1]+light.offset[1]);
              adjusted.add(uv);
            }
            part.material.lightMap = atlas;
            part.material.lightMapIntensity = night ? .42 : time==='dusk' ? .33 : .52;
            // Decode the RGB multiplier recorded by the SCN for this atlas region.
            part.material.onBeforeCompile = shader => {
              shader.uniforms.bakedGain = {value:new THREE.Vector3(...light.gain)};
              shader.fragmentShader = 'uniform vec3 bakedGain;\n' + shader.fragmentShader.replace(
                '#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(
                  'irradiance += lightMapIrradiance;', 'irradiance += lightMapIrradiance * bakedGain;'));
            };
          }
          let batch;
          if (group.matrices.length === 1) {
            batch = new THREE.Mesh(geometry,part.material);
            batch.matrix.fromArray(group.matrices[0]);
            batch.matrixAutoUpdate = false;
          } else {
            batch = new THREE.InstancedMesh(geometry,part.material,group.matrices.length);
            const transform = new THREE.Matrix4();
            group.matrices.forEach((values,i) => batch.setMatrixAt(i, transform.fromArray(values)));
            batch.frustumCulled = false;
          }
          batch.name = group.name;
          // The ministry combat sequence plays inside an opening storybook.
          // Its native shots retain the book. The courtyard entry looks past it.
          if (place?.id==='ministry' && group.name==='wuzs_ms_shuben') {
            batch.visible=false;storyProps.push(batch);
          }
          batch.receiveShadow = !part.material.isMeshBasicMaterial;
          batch.castShadow = /^(hgwzhp_|haigexiaowu_)/.test(group.name);
          if (batch.castShadow && !batch.isInstancedMesh && !/dibiao|deng|boli|louti/.test(group.name)) solids.push(batch);
          if (place) {
            SceneLighting.mark(batch,true);
            if (!batch.isInstancedMesh && /qiang|fangzi|guizi|zhuozi|jiazi|zhuzi|wujian/.test(group.name)) solids.push(batch);
          }
          if (/^(?:huogewozi_(?:shu0|tree|dixing)|kuidiqi_kantai)/.test(group.name)) landscape.push(batch);
          scene.add(batch);
        });
        loaded += group.matrices.length;

      } catch (error) {
        console.error(group.name, error);
        failed++;
      }
      onProgress(loaded);
    }
  }
  await Promise.all(Array.from({length: 5}, loadGroups));
  return {solids,landscape,storyProps,waterNormals,loaded,failed};
}
