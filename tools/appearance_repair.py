"""Resolve native face families, shape bones, makeup masks and wardrobe grouping."""
from pathlib import Path
from functools import lru_cache
import json,hashlib,re,base64,xml.etree.ElementTree as ET
from PIL import Image
import numpy as np
from editable import ROOT,SOURCE,DEST,FLIP,model,texture
from dressing_catalog import meshkey,texkey,art,table
from core.face_shapes import read_mb,shape_by_name
OUT=ROOT/'theme/appearance-assets';OUT.mkdir(exist_ok=True)
items=json.load(open('/tmp/hpm-live-wear.json'));I=table('item');roles=table('role_face');shapes=table('face_shape');dress=table('role_dress')
meta=dict(patch={},faces={},makeup={},resources={},hairGroups={});audit=[]
@lru_cache(None)
def publish(key):
 if not key:return ''
 p=DEST/'wear'/(key+'.js')
 if not p.exists():return ''
 if not (ROOT/'dist/editable/wear'/(key+'.js')).exists():
  (OUT/p.name).write_bytes(p.read_bytes());meta['resources'][key]='theme/appearance-assets/'+p.name
  data=json.JSONDecoder().raw_decode(p.read_text().split(',',1)[1])[0]
  if isinstance(data,list) and len(data)==2 and isinstance(data[1],dict):
   for child in data[1].values():publish(child)
 return key
@lru_cache(None)
def image(path):
 if not path:return ''
 p=SOURCE/Path(path.replace('\\','/').lower()).with_suffix('.astc')
 if not p.exists():return ''
 return publish(texkey(texture(p)))
@lru_cache(None)
def mask_data(path):
 if not path:return ''
 p=SOURCE/Path(path.replace('\\','/').lower()).with_suffix('.astc')
 if not p.exists():return ''
 im=Image.open(texture(p)).convert('RGBA')
 return resource(dict(width=im.width,height=im.height,rgba=base64.b64encode(im.tobytes()).decode()),'mask:'+path)
def resource(value,identity):
 key='f'+hashlib.sha1(identity.encode()).hexdigest()[:16]
 (OUT/(key+'.js')).write_text('window.wearResource('+json.dumps(key)+','+json.dumps(value,separators=(',',':'))+');')
 meta['resources'][key]='theme/appearance-assets/'+key+'.js';return key
@lru_cache(None)
def material(path):
 p=Path(path).with_suffix('.mtg');params={}
 if not p.exists():return params
 try:root=ET.fromstring(p.read_bytes())
 except ET.ParseError:return params
 for node in root.findall('.//Material/ParamTable/*'):
  v=node.get('Value','')
  if re.fullmatch(r'[-+0-9.eE, ]+',v):
   try:v=[float(x) for x in v.split(',')] if ',' in v else float(v)
   except ValueError:pass
  params[node.tag]=v
 for n in root.findall('.//ShaderMacro/*'):params[n.get('Key')]=n.get('Val')=='TRUE'
 return params
configs={}
for name in ['config','config_eye_split','config_eyebrow_split']:configs.update(json.load(open(SOURCE/'material_plus'/f'{name}.json')))
@lru_cache(None)
def dataset(name):
 p=SOURCE/'material_plus'/f'{name}_data.json';return json.load(p.open()) if p.exists() else {}
def parameters(name,key):
 row=dataset(name).get(str(key));cfg=configs.get(name,{})
 return {p[0].removeprefix('uniform_').removeprefix('marco_'):v for p,v in zip(cfg.get('params',[]),row[1:])} if row else {}
def shaders(params):
 result={k:v for k,v in params.items() if any(k.startswith(a) for a in ['Tint','COLORATION_','ColorPattern','DynamicPattern','ENABLE_','Albedo','Lips','BASE_FACE','BaseFace'])}
 for k in ['Tex0','RGBAMaskTex','BaseFaceColorTintMap','AlbedoTintMaskTex','LipBlendTex','DynamicPatternTex','PatternMaskTex','ColorPatternTex']:
  if isinstance(params.get(k),str) and params[k]:result[k]=image(params[k])
 if params.get('RGBAMaskTex'):result['RGBAMaskData']=mask_data(params['RGBAMaskTex'])
 return result
@lru_cache(None)
def family(folder):
 path=SOURCE/folder;name=path.name
 g=path/(name+'.gim')
 if not g.exists():g=path/(name+'_all.gim')
 if not g.exists():g=next(iter(sorted(path.glob(name+'_0[1-9].gim'))),None)
 if not g:return None
 text=g.read_text(errors='replace');match=re.search(r'\bMesh\s*=\s*"([^"]+)"',text)
 mesh=SOURCE/match[1].replace('\\','/').lower() if match else g.with_suffix('.mesh')
 m,t=meshkey(str(g.relative_to(SOURCE)))
 if not m:return None
 publish(m);t=[publish(k) for k in t]
 spec=dict(m=m,t=t,parts={},shapes={},skin=shaders(material(g)))
 for variants in path.glob('*.mvar'):
  try:mv=json.loads(variants.read_text())
  except ValueError:continue
  for values in mv.values():
   columns=values.get('columns',[])
   for label,row in values.get('variants',{}).values():
    for idx,value in row.items():
     if 'BaseFaceColorTintMap' in columns[int(idx)][1] and 'fuse_mask' in str(value):spec['skin']['BaseFaceColorTintMap']=image(value)
 for role,pattern in [('left','*_eye_l_*.gim'),('right','*_eye_r_*.gim'),('brow','*_eyebrow_*.gim')]:
  p=next(iter(sorted(path.glob(pattern))),None)
  if p:
   key,tex=meshkey(str(p.relative_to(SOURCE)));shader=shaders(material(p))
   if role in ['left','right'] and not shader.get('RGBAMaskData'):shader['RGBAMaskData']=mask_data('model/texture/eye/eye_01/eye_01_rs_01.png')
   spec['parts'][role]=dict(m=publish(key),t=[publish(k) for k in tex],shader=shader)
 if mesh.exists():
  base=model(mesh)
  for mb in path.glob('*.mb'):
   try:
    mapped=shape_by_name(read_mb(mb.read_bytes()),base)
    matrices={n:(FLIP@v.T@FLIP).T.flatten().round(7).tolist() for n,v in mapped.items()}
    spec['shapes'][mb.stem]=resource(matrices,str(mb.relative_to(SOURCE)))
   except (ValueError,np.linalg.LinAlgError) as e:audit.append([str(mb.relative_to(SOURCE)),str(e)])
 sex=1 if '/boy/' in folder else 2;number=int(name.split('_')[-1])
 uv=dataset('eye_shadow').get(str(sex*100000000+number))
 if uv:spec['eyeShadowUV']=uv[4:8]
 meta['faces'][folder]=spec;return spec
for r in items:
 raw=I.get(r['id'],{});slot=r['s'];cfg={};patch={}
 if slot==2:
  f=roles.get(str(raw.get('mini_type')),{}) if raw.get('sub_type')==19 else {}
  shape=shapes.get(str(f.get('shape_id')),{});name=shape.get('face_model')
  if name:
   folder=f"model/character/appearance/{'boy' if r['sex']==1 else 'girl'}/high/body/{name}";suffix=f.get('bone_suffix','0');preset=name+'_'+suffix
   patch.update(sort=f.get('sort',0),hidden=bool(f.get('hide_in_ui')),faceClass='精致脸型' if r['n'].startswith('精致') else '基础脸型')
  else:folder=str(Path(r['g']).parent);preset=Path(r['g']).stem;patch.update(hidden=True,faceClass='旧版脸型')
  spec=family(folder)
  if spec:
   patch.update(m=spec['m'],t=spec['t'],faceFamily=folder,faceShape=spec['shapes'].get(preset,''))
   if f:patch['g']=folder+'/'+preset+'.gim'
  else:patch['unavailable']='此脸型的基础模型尚未匹配';audit.append([r['id'],patch['unavailable']])
 elif slot in [15,28,18,22,26,20,21]:
  cfgname={15:'face_edit',28:'face_edit',18:'face_eyecolor',22:'face_eyetype',26:'face_eyebrow',20:'face_lips',21:'face_skincolor'}[slot]
  cfg=table(cfgname).get(str(raw.get('mini_type')),{});patch.update(sort=cfg.get('sort',cfg.get('order',0)),hidden=bool(cfg.get('hide_in_ui')))
  if slot in [15,28]:
   typ=cfg.get('mp_type');decalid=cfg.get('mp_decal_id');settings={}
   if typ=='eye_shadow':
    row=dataset('eye_shadow_texture').get(str(r['sex']*100000000+int(decalid or 0)))
    tex=image(row[1]) if row else ''
    if tex:patch['decal']=tex
    settings=dict(type=typ,brightness=cfg.get('bright',1))
   else:
    settings=dict(type=typ,mp=decalid,brightness=cfg.get('bright',1),special=cfg.get('special_solution',{}))
   meta['makeup'][r['id']]=settings
  elif slot==18:
   settings=parameters('eye_color_split',cfg.get('eye_color'));meta['makeup'][r['id']]=dict(tint=settings)
  elif slot==26:
   settings=parameters('eyebrow_color_split',cfg.get('eyebrow_color'));meta['makeup'][r['id']]=dict(tint=settings)
  elif slot==22:
   settings=shaders(parameters('eye_mask_split',cfg.get('eye_mask_mat')));meta['makeup'][r['id']]=dict(mask=settings)
  elif slot==20:meta['makeup'][r['id']]=dict(tint=shaders(parameters('mouth_color',cfg.get('lips_color'))))
  elif slot==21:meta['makeup'][r['id']]=dict(skin=shaders(parameters('new_skin',cfg.get('model_mtg_id'))))
 if slot==1:
  d=dress.get(str(raw.get('mini_type')),{})
  patch['hairClass']='染色款' if d.get('is_hair_color') else '基础发型' if raw.get('name')=='name_chuangjue' else '时装发型';patch['sort']=-d.get('view_priority',0)
 if patch:meta['patch'][r['id']]=patch
for key,row in table('color_hair').items():
 variants=[str(x) for x in row['color_hair_items']];meta['hairGroups'][key]=[key,*variants]
 for v in variants:meta['patch'].setdefault(v,{})['hairParent']=key
meta['decalTables']={}
for name in ['face_decal_to_blush','old_face_decal_to_blush']:
 meta['decalTables'][name]={}
 for key in dataset(name):
  p=parameters(name,key)
  meta['decalTables'][name][key]=dict(key=image(p.get('FaceMaskTex2')),uv=[p.get(k,1) for k in ['FaceMaskUV_SX2','FaceMaskUV_SY2','FaceMaskUV_W2','FaceMaskHW_Ratio2']],left=p.get('FaceMaskOnlyLeftEnable2'),right=p.get('FaceMaskOnlyRightEnable2'),brightness=p.get('FaceMaskBright2',1),blend=p.get('EYE_SHADOW_BLEND_ENABLE2',True))
(ROOT/'theme/appearance-data.js').write_text('window.faceRuntime='+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+';for(const item of wearItems)Object.assign(item,faceRuntime.patch[item.id]);\n')
(ROOT/'editable/appearance-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
print('faces',len(meta['faces']),'shape resources',sum(len(x['shapes']) for x in meta['faces'].values()),'assets',len(meta['resources']),'issues',audit)
