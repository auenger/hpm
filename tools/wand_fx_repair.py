"""Preserve native SFX model transforms, textures and keyframe uniforms for the web viewer."""
from dressing_catalog import ROOT,SOURCE,DEST,meshkey,texkey
from editable import texture
from pathlib import Path
from functools import lru_cache
import json,xml.etree.ElementTree as ET
OUT=ROOT/'theme/fx-assets';OUT.mkdir(exist_ok=True)
paths={p for w in json.load(open(DEST/'wand-audit.json')) for p in [*w['static'],w.get('attack')] if p}
meta={};resources={};audit=[]
@lru_cache(None)
def publish(key):
 if not key:return ''
 p=DEST/'wear'/(key+'.js')
 if not p.exists():return ''
 if not (ROOT/'dist/editable/wear'/(key+'.js')).exists():
  (OUT/p.name).write_bytes(p.read_bytes());resources[key]='theme/fx-assets/'+p.name
  value=json.JSONDecoder().raw_decode(p.read_text().split(',',1)[1])[0]
  if isinstance(value,list) and len(value)==2 and isinstance(value[1],dict):
   for child in value[1].values():publish(child)
 return key
@lru_cache(None)
def image(path):
 if not path:return ''
 p=SOURCE/Path(path.replace('\\','/').lower()).with_suffix('.astc')
 return publish(texkey(texture(p))) if p.exists() else ''
def values(v):
 try:return [float(x) for x in v.split(',')] if ',' in v else float(v)
 except ValueError:return v
def frames(node):
 if node is None:return []
 return [[float(f.get('Time','0')),values(f.get('Value','0'))] for f in node.findall('Frame')]
def xml(p):return ET.fromstring(p.read_bytes().decode('gb18030','replace').lstrip('\ufeff'))
for path in sorted(paths):
 p=SOURCE/path
 if not p.exists():continue
 try:root=xml(p)
 except ET.ParseError:continue
 layers=[];meta[path]=layers
 def visit(node):
  if node.get('FxIgnore','').upper()=='TRUE':return
  if node.tag=='Model':
   g=node.get('ModelName','').replace('\\','/').lower();m,_=meshkey(g)
   if not m:audit.append([path,g,'missing mesh']);return
   params={};mtg=(SOURCE/g).with_suffix('.mtg')
   if mtg.exists():
    try:mat=xml(mtg);params={n.tag:values(n.get('Value','')) for n in mat.findall('.//Material/ParamTable/*')}
    except ET.ParseError:pass
   tracks={}
   for u in node.findall('./ShaderComponent/Uniforms/Variables/Semantic'):
    name=u.get('Name');value=u.get('Value','');typ=u.get('Type','')
    if 'KeyFrame' in typ or value.endswith('_Keyframe'):
     track=frames(node.find('./ShaderComponent/Uniforms/'+value))
     if track:tracks[name]=track
    else:params[name]=values(value)
   for key in list(params):
    if key.startswith('Tex') and isinstance(params[key],str):params[key]=image(params[key])
   pos=values(node.get('PosOffset','0,0,0'));pos[0]*=-1
   scale=frames(node.find('ScaleFrame')) or [[0,1]]
   axes=node.find('TrackScale');axis_scales=[]
   if axes is not None:
    axis_scales=[frames(axes.find(a+'Scale')) or [[0,1]] for a in 'XYZ']
    if axes.get('YZCopyFromX')=='TRUE':axis_scales=[axis_scales[0]]*3
   rotate=node.find('TrackRotate');rotation=None
   if rotate is not None:rotation=dict(axis=values(rotate.get('AxesDir','0,1,0')),start=float(rotate.get('StartAngle','0')),end=float(rotate.get('EndAngle','0')),time=float(rotate.get('TimeLen','1')))
   fixed=node.find('TrackFixPoint');forward=values(fixed.get('Forward','0,0,1,0'))[:3] if fixed is not None else None
   layer=dict(m=publish(m),pos=pos,scale=scale,axes=axis_scales,rotation=rotation,forward=forward,params=params,tracks=tracks,life=float(node.get('FxLifeSpan','1')) or 1,delay=float(node.get('FxStartTime','0')),loop=node.get('InheritEndLessPlay')=='TRUE' or root.get('Loop')=='TRUE',blend=int(node.get('TransparentMode','5')))
   layers.append(layer)
  for child in node:visit(child)
 visit(root)
(ROOT/'theme/wand-fx-data.js').write_text('window.nativeWandFX='+json.dumps(meta,separators=(',',':'))+';window.fxResources='+json.dumps(resources)+';\n')
(DEST/'wand-fx-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
print('effects',len(meta),'models',sum(map(len,meta.values())),'assets',len(resources),'unresolved',len(audit))
