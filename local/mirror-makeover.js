// Accents in the scene's AAC timeline. Each pose works in both seek directions.
export const cues = {hair:3.49, dress:4.42, shoes:5.35, bag:6.29};

export function makeoverLooks(items) {
  return [
    {dress:items.get('1045403002'), hair:items.get('10451028')},
    {dress:items.get('10423028'), hair:items.get('10450168')}
  ];
}

// Half-open triangle ranges from the original meshes' connected shoe components.
// The circus shoes include their ankle ribbons and the bare legs above them.
// The Gothic boots have built-in stockings, distinct from the long skirt.
const footwearTriangles = {
  7226:[[284,327],[605,648],[1304,2190],[3532,3576],[4872,4904],[5424,5564],[6168,6496],[6594,7166]],
  396:[[0,160]],
  2630:[[466,1148]],
  5650:[[1,9],[95,189],[235,285],[515,551],[1097,1553],[1681,1701],[3164,3180],[3246,3541],[3607,3886],[4867,5143],[5569,5591]]
};

function splitWardrobe(group, liftSkirt) {
  const clothing = [], shoes = [], meshes = [];
  let skirt;
  group.visible = true;
  group.traverse(node => { if (node.isMesh) meshes.push(node); });
  for (const mesh of meshes) {
    clothing.push(mesh);
    const geometry = mesh.geometry, index = geometry.index;
    const ranges = footwearTriangles[index?.count / 3];
    if (!ranges) continue;
    const isShoe = new Uint8Array(index.count);
    for (const [start,end] of ranges) isShoe.fill(1, start*3, end*3);
    const garmentIndices = [], shoeIndices = [];
    for (let i=0; i<index.count; i++) {
      (isShoe[i] ? shoeIndices : garmentIndices).push(index.getX(i));
    }
    // Both pieces share the original skeleton, weights, UVs and bind matrix.
    const footwear = mesh.clone(false);
    footwear.geometry = geometry.clone();
    footwear.geometry.setIndex(shoeIndices);
    mesh.parent.add(footwear);
    shoes.push(footwear);
    geometry.setIndex(garmentIndices);
    if (liftSkirt) {
      const pos = geometry.attributes.position;
      const offset = new THREE.BufferAttribute(new Float32Array(pos.count*3), 3);
      for (const vertex of new Set(garmentIndices)) {
        const x = pos.getX(vertex), y = pos.getY(vertex);
        const side = THREE.MathUtils.smoothstep(x, .35, 2.65);
        const fabric = 1 - THREE.MathUtils.smoothstep(y, 6.8, 9.9);
        offset.setXYZ(vertex, 2.35*side*fabric, 3.30*side*fabric, .30*side*fabric);
      }
      geometry.morphTargetsRelative = true;
      geometry.morphAttributes.position = [offset];
      mesh.material = mesh.material.clone();
      mesh.material.morphTargets = true;
      mesh.updateMorphTargets();
      skirt = mesh;
    }
  }
  return {clothing, shoes, skirt};
}

export function stageMakeover(actor, looks) {
  const costumes = looks.map((look, i) => {
    const part = item => actor.root.children.find(group => group.userData.item === item);
    return {...splitWardrobe(part(look.dress), i === 1), hair:part(look.hair)};
  });
  return time => {
    for (const [i, costume] of costumes.entries()) {
      costume.hair.visible = Number(time >= cues.hair) === i;
      for (const mesh of costume.clothing) mesh.visible = Number(time >= cues.dress) === i;
      for (const mesh of costume.shoes) mesh.visible = Number(time >= cues.shoes) === i;
    }
    const ease = THREE.MathUtils.smoothstep;
    const shoeAccent = ease(time, 4.95, cues.shoes) * (1 - ease(time, cues.shoes, 5.75));
    const curtsy = ease(time, 10.12, 10.74) * (1 - ease(time, 10.75, 11.53));
    costumes[1].skirt.morphTargetInfluences[0] = .64*shoeAccent + curtsy;
  };
}

export async function prepareHandbag(actor, scene, items) {
  const T = THREE;
  const model = await ballroomWear(items.get('10499655'));
  // The original shoulder bag is slanted in its bind pose. Put its strap apex
  // at the pivot and rotate the pouch underneath it for a hand-held grip.
  model.position.set(1.05, -13.99, -.10);
  const strap = new T.Group(), pivot = new T.Group();
  strap.add(model);
  strap.rotation.z = -.54;
  pivot.add(strap);
  pivot.scale.setScalar(.71);
  SceneLighting.mark(model);
  scene.add(pivot);
  const index = actor.rig.get('bip001_r_finger1')[0];
  const thumb = actor.rig.get('bip001_r_finger0')[0];
  const tip = new T.Vector3();
  return (visible, swing) => {
    pivot.visible = visible;
    if (!visible) return;
    index.getWorldPosition(pivot.position);
    thumb.getWorldPosition(tip);
    pivot.position.lerp(tip, .35);
    pivot.rotation.set(.06, 1.25 + swing * .35, swing, 'YXZ');
  };
}
