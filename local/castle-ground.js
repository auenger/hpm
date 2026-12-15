// Index the native walk surfaces by X/Z. A height limit keeps a walker below
// overhead bridges and permits landing on the upper deck when approaching it.
export function indexGround(triangles, minimum = -17) {
  const cells = new Map(), size = 100;
  for (let i = 0; i < triangles.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangles.subarray(i, i + 9);
    const ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < .0001) continue;
    const tri = {ax, ay, az, ux, uz, vx, vz, dy1: by - ay, dy2: cy - ay, det};
    for (let x = Math.floor(Math.min(ax,bx,cx)/size); x <= Math.floor(Math.max(ax,bx,cx)/size); x++) {
      for (let z = Math.floor(Math.min(az,bz,cz)/size); z <= Math.floor(Math.max(az,bz,cz)/size); z++) {
        const key = x + ',' + z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(tri);
      }
    }
  }
  return (x,z,ceiling) => {
    const cell = cells.get(Math.floor(x/size) + ',' + Math.floor(z/size));
    let best = -Infinity;
    for (const t of cell || []) {
      const dx = x-t.ax, dz = z-t.az;
      const u = (dx*t.vz-dz*t.vx)/t.det, v = (dz*t.ux-dx*t.uz)/t.det;
      if (u < -.00001 || v < -.00001 || u+v > 1.00001) continue;
      const y = t.ay + u*t.dy1 + v*t.dy2;
      if (y <= ceiling && y > minimum && y > best) best = y;
    }
    return best;
  };
}
