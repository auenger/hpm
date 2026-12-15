"""Index the exposed skin mesh and material paired with each outfit GIM."""
from dressing_catalog import ROOT, meshkey
from pathlib import Path
import json

rows=json.loads((ROOT/'wear-catalog.js').read_text().split('=',1)[1].split(';window.wearSockets')[0])
bodies={}
for path in sorted({r['g'] for r in rows if r['s']==3}):
    p=Path(path)
    model,textures=meshkey(str(p.with_stem(p.stem+'_body')))
    if model:
        bodies[path]={'m':model,'t':textures}
(ROOT/'theme/outfit-bodies.js').write_text('window.outfitBodies='+json.dumps(bodies,separators=(',',':'))+';')
print(len(bodies),'outfit bodies;',sum(any(row['t']) for row in bodies.values()),'with material overrides')
