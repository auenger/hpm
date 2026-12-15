"""Restore native .mvar diffuse variants without changing original meshes."""
from editable import ROOT,SOURCE,texture
import json,hashlib,base64,io
from PIL import Image
output=ROOT/'release-build/updates-source/theme/outfit-materials';output.mkdir(parents=True,exist_ok=True)
role=json.load(open(ROOT/'configs/role_dress.json'))
rows=json.loads((ROOT/'wear-catalog.js').read_text().split('window.wearItems=',1)[1].split(';window.wearSockets=')[0])
patch={};resources={}
for row in rows:
 if row['s']!=3 or '_182_wyds' not in row['g']:continue
 item=json.load(open(ROOT/'configs/item.json'))[row['id']];d=role[str(item['mini_type'])]
 mvar=json.loads((SOURCE/row['g']).with_suffix('.mvar').read_text())
 textures=[]
 for mat in mvar.values():
  column=next(i for i,v in enumerate(mat['columns']) if v[1]=='uniform_Tex0')
  rel=mat['variants'][str(d.get('model_mtg_id',0))][1][str(column)].replace('\\','/').lower()
  p=texture(SOURCE/rel);im=Image.open(p);buf=io.BytesIO();im.save(buf,'WEBP',quality=95,method=6)
  key='t'+hashlib.sha1(buf.getvalue()).hexdigest()[:16]
  (output/(key+'.js')).write_text('window.wearResource('+json.dumps(key)+','+json.dumps('data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode())+');')
  resources[key]='theme/outfit-materials/'+key+'.js';textures.append(key)
 patch[row['id']]=textures
 print(row['id'],row['n'],rel,im.size,key)
(ROOT/'theme/outfit-materials.js').write_text('window.outfitMaterialOverrides='+json.dumps(patch,separators=(',',':'))+';\nwindow.materialResources='+json.dumps(resources,separators=(',',':'))+';\nfor(const item of window.wearItems)if(window.outfitMaterialOverrides[item.id]){item.t=window.outfitMaterialOverrides[item.id];item.alphaTest=0.5;}\n')
