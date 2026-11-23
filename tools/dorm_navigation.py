"""Read floor polygons from the four Detour tiles referenced by the dorm nav header."""
import struct,re,json
from pathlib import Path
root=Path(__file__).resolve().parents[1];folder=root/'originals/comm/nav/sushe_new';polygons=[]
for name in re.findall(rb'-?\d+_-?\d+_\d+\.tile',folder.with_suffix('.nav').read_bytes()):
    data=(folder/name.decode()).read_bytes()
    if data[8:12]!=b'VAND':raise ValueError(name)
    count,vertices=struct.unpack_from('<2I',data,32)
    points=list(struct.iter_unpack('<3f',data[108:108+12*vertices]))
    for i in range(count):
        offset=108+12*vertices+32*i;indices=struct.unpack_from('<6H',data,offset+4)[:data[offset+30]]
        if len(indices)<3 or data[offset+31]>>6:continue
        poly=[points[j] for j in indices]
        if max(abs(p[1]) for p in poly)<4:polygons.append([[-round(x,3),round(z,3)] for x,y,z in poly])
(root/'theme/dorm-nav.js').write_text('window.floorPolygons='+json.dumps(polygons,separators=(',',':'))+';')
print(len(polygons),'polygons')
