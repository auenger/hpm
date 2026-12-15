"""Local preview index for the archived outfit effects. Keeps native sprite textures,
source frame curves and direct effect meshes; does not emulate the full game engine."""
from editable import ROOT, SOURCE, DEST, texture, mesh_glb
from pathlib import Path
from functools import lru_cache
from PIL import Image
import json, xml.etree.ElementTree as ET, re, math

def j(name):return json.load(open(ROOT/'configs'/(name+'.json')))
items=j('item');dress=j('role_dress');persistent=j('changzhu')
wear=json.JSONDecoder().raw_decode((ROOT/'wear-catalog.js').read_text().split('=',1)[1])[0]

def numbers(s, default=None):
 try:
  vals=[float(x) for x in s.split(',')];return vals if len(vals)>1 else vals[0]
 except (ValueError,AttributeError):return default

def vector(s, default=(0,0,0)):
 v=numbers(s,list(default));return (v+[0,0,0])[:3] if isinstance(v,list) else list(default)

def num(v,default=0):
 x=numbers(v,default);return x if isinstance(x,(float,int)) and math.isfinite(x) else default

def frames(n,key):
 x=n.find(key)
 if x is None:return []
 result=[]
 for f in x.findall('Frame'):
  t=num(f.get('Time'));v=numbers(f.get('Value'))
  if v is not None:result.append([t,v])
 return sorted(result,key=lambda v:v[0])

def normal(p):return (p or '').replace('\\','/').lower()

@lru_cache(None)
def tex(path):
 local=SOURCE/Path(normal(path)).with_suffix('.astc')
 if not local.is_file():return None
 png=texture(local);size=Image.open(png).size;rects=[]
 if path.lower().endswith('.spr'):
  spr=SOURCE/normal(path)
  if spr.is_file():
   for line in spr.read_text(errors='replace').splitlines()[3:]:
    vals=line.split()
    if len(vals)>=5:
     try:x0,y0,x1,y1=map(int,vals[-4:]);rects.append([x0/size[0],1-(y1+1)/size[1],(x1-x0+1)/size[0],(y1-y0+1)/size[1]])
     except ValueError:pass
 return {'url':str(png.relative_to(ROOT)),'frames':rects,'source':normal(local.relative_to(SOURCE).as_posix())}

@lru_cache(None)
def asset(path):
 p=(SOURCE/normal(path)).with_suffix('.mesh')
 if not p.is_file():return None
 try:
  mesh_glb(p);glb=(DEST/'models'/p.relative_to(SOURCE)).with_suffix('.glb')
  if glb.is_file():return str(glb.relative_to(ROOT))
 except Exception as ex:print('mesh skip',path,str(ex)[:100],flush=True)
 return None

index={};effects={};missing=[]
for item in wear:
 if item.get('s')!=3 or not item.get('m'):continue
 row=dress.get(str(items.get(item['id'],{}).get('mini_type')),{})
 cfg=persistent.get(str(row.get('persist_effect_id')),{});idle=cfg.get('sfx_path','');move=row.get('move_effect','')
 if not (idle or move):continue
 entry={'name':item['n'],'dressId':row.get('id'),'socket':cfg.get('socket_point','fx'),'idle':idle if idle.endswith('.sfx') else '', 'move':move if move.endswith('.sfx') else ''}
 if not (entry['idle'] or entry['move']):continue
 index[item['id']]=entry

wand_paths={p for w in json.load(open(DEST/'wand-audit.json')) for p in [*w['static'],w.get('attack')] if p}
wand_effects={}
for path in sorted(wand_paths | set(p for row in index.values() for p in [row['idle'],row['move']] if p)):
 source=SOURCE/path
 if not source.is_file():missing.append(path);continue
 try:root=ET.fromstring(source.read_bytes().decode('gb18030','replace').lstrip('\ufeff'))
 except Exception as ex:missing.append(path);continue
 layers=[];unsupported={}
 def visit(n, parent=(0,0,0), delay=0):
  if n.get('FxIgnore','').upper()=='TRUE':return
  pos=vector(n.get('PosOffset'));pos[0]*=-1;pos=[round(a+b,5) for a,b in zip(pos,parent)];delay+=num(n.get('FxStartTime'))
  tag=n.tag;life=max(.1,num(n.get('FxLifeSpan'),1));base={'kind':tag,'name':n.get('Name',''),'pos':pos,'delay':round(delay,4),'life':life,'loop':n.get('InheritEndLessPlay','').upper()=='TRUE' or root.get('EndLessPlay','').upper()=='TRUE'}
  if tag in ('ParticleSystem','Sprite'):
   t=tex(normal(n.get('Texture')))
   if t:
    base.update(randomFrame=n.get('SprStartRandom')=='TRUE',initialAngle=num(n.get('OrigDegree')),emitAtBegin=n.get('EmitAtBegin')=='TRUE',colorType=int(num(n.get('ColorType'))),texture=t,blend=int(num(n.get('BlendMode'),5)),color=frames(n,'ColorFrame'),colorPar=frames(n,'ColorFramePar'),size=frames(n,'SpriteScaleFrame'),height=frames(n,'SpriteHeightFrame'),ratio=frames(n,'HWRatioFrame'),radius=frames(n,'EmissionRadiusFrame'),velocityMin=frames(n,'MinSpriteVelocityFrame'),velocityMax=frames(n,'MaxSpriteVelocityFrame'),gravity=frames(n,'GravityFrame'),spin=frames(n,'RotDegreeSpeedFrame'),accel=vector(n.get('AccelForward'),(0,1,0)),plane=vector(n.get('PlaneDir'),(0,1,0)),particleDir=vector(n.get('ParticleDir'),(0,1,0)),rate=num(n.get('ParticlesPerSecond'),1),minLife=num(n.get('MinSpriteLifespan'),1),maxLife=num(n.get('MaxSpriteLifespan'),1),minRadius=num(n.get('MinRadius'),.5),maxRadius=num(n.get('MaxRadius'),1),emissionHeight=num(n.get('EmissionHight'),0),emissionType=int(num(n.get('EmissionType'),0)),spriteRadius=num(n.get('Radius'),1),randomRotate=n.get('RandomOrigRotate','').upper()=='TRUE',spriteSpeed=num(n.get('SprSpeedRate'),1),trackScale=frames(n.find('TrackScale'),'XScale') if n.find('TrackScale') is not None else [],direction=vector(n.get('Direction'),(0,1,0)),dirType=int(num(n.get('DirType'),0)))
    layers.append(base)
   else:unsupported['Texture missing']=unsupported.get('Texture missing',0)+1
  elif tag=='Model' and path not in wand_paths:
   model=asset(normal(n.get('ModelName')))
   if model:
    params={};curves={};shader_textures={}
    for u in n.findall('./ShaderComponent/Uniforms/Variables/Semantic'):
     name=u.get('Name','');value=u.get('Value','');curve=frames(n.find('./ShaderComponent/Uniforms'),value) if n.find('./ShaderComponent/Uniforms') is not None else []
     if name.startswith('Tex') and '/' in normal(value):
      parsed=tex(normal(value))
      if parsed:shader_textures[name]=parsed
     elif curve:curves[name]=curve
     elif number:=numbers(value):params[name]=number
     elif number==0:params[name]=0
    track=n.find('TrackScale');rot=n.find('TrackRotate');fx=n.find('TrackFixPoint')
    base.update(model=model,sourceModel=normal(n.get('ModelName')),blend=int(num(n.get('TransparentMode'),5)),scale=frames(n,'ScaleFrame'),axes=[frames(track,x+'Scale') for x in 'XYZ'] if track is not None else [[],[],[]],params=params,curves=curves,shaderTextures=shader_textures,forward=vector(fx.get('Forward')) if fx is not None else None,rotation={'axis':vector(rot.get('AxesDir'),(0,1,0)),'start':num(rot.get('StartAngle')),'end':num(rot.get('EndAngle')),'time':max(.05,num(rot.get('TimeLen'),1))} if rot is not None else None)
    layers.append(base)
   else:unsupported['Model missing']=unsupported.get('Model missing',0)+1
  elif tag in ('ParticleRes','PostProcess','Ribbon','Trail','Light'):
   unsupported[tag]=unsupported.get(tag,0)+1
  for child in n:
   if child.tag in ('Dummy','ParticleSystem','ParticleRes','Sprite','Model','PostProcess','Ribbon','Trail','Light'):visit(child,pos,delay)
 visit(root)
 target=wand_effects if path in wand_paths else effects
 target[path]={'layers':layers,'unsupported':unsupported}
 print(path.split('/')[-1],len(layers),unsupported,flush=True)
for row in index.values():
 for k in ['idle','move']:
  if row[k] not in effects:row[k]=''
index={k:v for k,v in index.items() if v['idle'] or v['move']}
result={'wandEffects':wand_effects,'items':index,'effects':effects,'missing':missing,'stats':{'items':len(index),'persistentItems':sum(bool(v['idle']) for v in index.values()),'movingItems':sum(bool(v['move']) for v in index.values()),'effects':len(effects),'layers':sum(len(v['layers']) for v in effects.values())}}
(ROOT/'local/outfit-fx-catalog.js').write_text('window.outfitFxCatalog='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n')
print(result['stats'], 'missing',missing,flush=True)
