from dressing_catalog import *
from editable import texture
from pathlib import Path
faces=table('role_face');shapes=table('face_shape')
edits={};hair={}
for k,r in table('item').items():
    if r.get('type')!=200 or r.get('sub_type')!=19:continue
    role=faces.get(str(r.get('mini_type')),{});shape=shapes.get(str(role.get('shape_id')),{})
    name=shape.get('face_model','');sex='boy' if r.get('sex')==1 else 'girl'
    path=r.get('model_path') or (f"model/character/appearance/{sex}/high/body/{name}/{name}_{role.get('bone_suffix','01')}.gim" if name else '')
    if path:
        m,t=meshkey(path)
        edits[k]=dict(s=2,g=path,m=m,t=t,config='role_face')
for row in table('hair_color_tex').values():
    paths=[row.get(n,'') for n in ['high_qs_tex','high_rs_tex']]
    if paths[0]:
        hair[str(Path(paths[0]).parent)]=[texkey((DEST/'textures'/p).with_suffix('.png')) if p else '' for p in paths]
palette=[]
for k,v in table('hair_color').items():
    rgb=[round(x*255) for x in v['color_value'][:3]]
    palette.append(dict(id='haircolor'+k,n='发色 '+k,s=19,sex=3,g='hair_color',m='',t=[],b=[],p=0,i='',tags=['染发'],r=2,color='#%02x%02x%02x'%tuple(rgb),d=''))
(ROOT/'theme/appearance-colors.js').write_text('window.hairMasks='+json.dumps(hair)+';{const faceRows='+json.dumps(edits,ensure_ascii=False)+';for(const r of wearItems)Object.assign(r,faceRows[r.id]);}wearItems.push(...'+json.dumps(palette,ensure_ascii=False)+');')
