"""Index the original face UI and resolve the face-edit UV decal textures."""
from editable import ROOT,SOURCE,texture
from pathlib import Path
import json,base64,hashlib,mimetypes
def table(n):return json.loads((ROOT/'configs'/(n+'.json')).read_text())
art={}
for f in ('gallery.js','updates.js'):
    for a in json.loads((ROOT/f).read_text().split('=',1)[1].rstrip(';\n')):art[a[0]]=a[1]
labels=table('item_text_cn')
mapping={15:'face_edit',28:'face_edit',26:'face_eyebrow',22:'face_eyetype',21:'face_skincolor',20:'face_lips',18:'face_eyecolor',19:'face_haircolor'}
tables={k:table(k) for k in set(mapping.values())};rows=[]
for key,item in table('item').items():
    st=item.get('sub_type')
    if item.get('type')!=200 or st not in mapping:continue
    n=mapping[st];cfg=tables[n].get(str(item.get('mini_type')),{});asset='';uv=[]
    if n=='face_edit' and cfg.get('res_path'):
        path=Path('model/texture/tiehua')/(cfg['res_path']+'.astc');asset=art.get(str(path),'')
        if not asset and (SOURCE/path).exists():asset=str(texture(SOURCE/path).relative_to(ROOT))
        uv=[cfg['uv_x'],cfg['uv_y'],cfg['uv_w'],cfg['uv_hw_ratio']]
        if not all(uv):asset=''
        if asset:
            f=ROOT/asset;short='d'+hashlib.sha1(asset.encode()).hexdigest()[:16]
            payload='data:'+mimetypes.guess_type(f)[0]+';base64,'+base64.b64encode(f.read_bytes()).decode()
            (ROOT/'editable/wear'/(short+'.js')).write_text('window.wearResource('+json.dumps(short)+','+json.dumps(payload)+');')
            asset=short
    text=lambda field:labels.get(item.get(field,''),{}).get('text_cn','')
    rows.append(dict(id=key,n=text('name') or str(key),s=st,sex=item.get('sex'),g=n,m='',t=[],b=[],i=art.get(str(Path(item.get('icon_path') or '_').with_suffix('.astc')),''),d=text('desc'),tags=[],p=item.get('collection_point',0),decal=asset,uv=uv,config=n))
(ROOT/'makeup-catalog.js').write_text('window.wearItems.push(...'+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+');')
print(len(rows),sum(bool(x['decal']) for x in rows))
