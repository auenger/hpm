"""Retain all .mb matrices and add compatible face presets as Blender-editable morph targets."""
import json,struct
from collections import defaultdict
from pathlib import Path
import numpy as np
import editable
from core.face_shapes import read_mb,shape_by_name,apply_shape

ed=editable.DEST;src=editable.SOURCE
groups=defaultdict(list);errs=[]
for p in (src/'model/character').rglob('*.mb'):
    try:mats=read_mb(p.read_bytes())
    except ValueError as e:errs.append([str(p.relative_to(src)),str(e)]);continue
    dest=(ed/'face-presets'/p.relative_to(src)).with_suffix('.json')
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_text(json.dumps({'source':str(p.relative_to(src)),'bone_matrices':{i:a.tolist() for i,a in mats.items()}},allow_nan=False))
    groups[p.parent].append((p,mats))
count=0
for folder,presets in groups.items():
    mesh=folder/(folder.name+'.mesh')
    glb=(ed/'models'/mesh.relative_to(src)).with_suffix('.glb')
    if not mesh.exists() or not glb.exists():continue
    raw=glb.read_bytes();n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);geo=doc['meshes'][0]
    if geo.get('weights'):count+=len(geo['weights']);continue
    build=editable.Document();build.doc=doc;build.buf=bytearray(raw[28+n:])
    base=editable.model(mesh);names=[];targets=[]
    for p,mats in presets:
        try:
            shape=apply_shape(base,shape_by_name(mats,base))
            diff=np.asarray(shape.position)-np.asarray(base.position)
            if not np.isfinite(diff).all() or np.max(np.abs(diff))<1e-7:continue
            diff[:,0]*=-1
            targets.append({'POSITION':build.accessor(diff,'VEC3',bounds=True)});names.append(p.stem)
        except (ValueError,np.linalg.LinAlgError) as e:errs.append([str(p.relative_to(src)),str(e)])
    if not targets:continue
    for pr in geo['primitives']:pr['targets']=targets
    geo['weights']=[0]*len(names);geo.setdefault('extras',{})['targetNames']=names
    editable.save_glb(doc,build.buf,glb);count+=len(names)
(ed/'face-presets/compatibility.json').write_text(json.dumps(errs))
print('matrices',sum(len(a) for a in groups.values()),'morph targets',count,'unmatched',len(errs))
