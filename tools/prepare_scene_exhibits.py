"""Prepare original, independent local asset exhibits and new dance pavilions.
Uses referenced archival objects, never the source scene's placements or layout.
"""
from editable import ROOT,SOURCE,Document,model,texture,save_glb
from pathlib import Path
from functools import lru_cache
import collections,concurrent.futures,hashlib,io,json,math,re,xml.etree.ElementTree as ET
import numpy as np
from PIL import Image

OUT=ROOT/'release-build/local-scene-props';OUT.mkdir(exist_ok=True,parents=True)
ARCH=ROOT/'local/scene-archive.json';DATA=json.loads(ARCH.read_text());ROWS=[r for r in DATA['rows'] if r['present']]
PROPS={};FAIL={};skipped=collections.Counter()

def canonical(s):return s.replace('\\','/').lower().lstrip('/')
def source_path(p):
 v=canonical(p)
 if v.startswith('res/'):v=v[4:]
 return v

def allowed(value):
 s=source_path(value)
 if not s.endswith('.gim') or not (re.search(r'(^|/)levelsets(?:_model)?/',s) or re.search(r'(^|/)model/(items|other)/',s)):return None
 p=(SOURCE/s).with_suffix('.mesh');stem=p.stem
 if re.search(r'(^|_)(col\d*|collision|xunlu|nav|shadow|mask|lod\d*|sky|skybox|terrain|ground|roof|bake|fx|culling|dixing|dimian|dibiao|ditan|qiang\d*|ding\d*|shuimian|pengzhuang|zhedang)(_|$)',stem,re.I):return None
 if re.search(r'colwall|pengzhuang|xunlu|tian kong|tiankong|yingzi|dixing',stem,re.I):return None
 if not p.is_file() or not p.with_suffix('.mtg').is_file() or p.stat().st_size>2500000:return None
 return str(p.relative_to(SOURCE))

@lru_cache(None)
def ref_tex(value):
 if not value:return None
 v=source_path(value);p=SOURCE/v
 for f in (p,p.with_suffix('.astc')):
  if f.is_file():
   try:return texture(f)
   except Exception:pass
 return None

@lru_cache(None)
def resolve_tex(path):
 try:
  root=ET.parse(path.with_suffix('.mtg'));mats=root.findall('.//Material');result=[]
  for m in mats:
   table=m.find('ParamTable');opts=[]
   if table is not None:
    for node in table:
     key=node.tag.lower();val=node.get('Value','')
     if key in ('tex0','diffusemap','diffuse','basemap','basecolormap','albedomap','maintex','u_main_tex','tex_diffuse','diffusetexture') or ('diffuse' in key and 'color' not in key):opts.append((0 if key=='tex0' else 1,val))
   resolved=next((z for _,v in sorted(opts) if (z:=ref_tex(v)) is not None),None)
   state=m.find('RenderStates');alpha=int(state.get('AlphaRef','0')) if state is not None else 0
   result.append((resolved,alpha,m.get('Name','')))
  return result
 except Exception:return []

def convert(source):
 if source in PROPS:return PROPS[source]
 if source in FAIL:return None
 p=SOURCE/source;key=hashlib.sha1(source.encode()).hexdigest()[:16];dest=OUT/(key+'.glb');meta=OUT/(key+'.json')
 try:
  if dest.is_file() and meta.is_file() and dest.stat().st_mtime>=max(p.stat().st_mtime,Path(__file__).stat().st_mtime):
   row=json.loads(meta.read_text());PROPS[source]=row;return row
  mats=resolve_tex(p)
  if not any(m[0] for m in mats):raise ValueError('没有可匹配的基础材质贴图')
  m=model(p)
  if m.has_bones:raise ValueError('骨骼物件不作为静态场景道具')
  pos=np.array(m.position,dtype=np.float32);pos[:,0]*=-1
  if len(pos)<3 or len(pos)>100000:raise ValueError('顶点数超出轻量展示阈值')
  low=pos.min(0);high=pos.max(0);dims=high-low
  if not np.isfinite(dims).all() or max(dims)<.05 or max(dims)>600:raise ValueError('物件边界不适合独立展台')
  if dims[1]<.12:raise ValueError('无立体高度')
  # Center the standalone object; its actual source layout or transforms are intentionally not used.
  pos[:,0]-=(low[0]+high[0])/2;pos[:,2]-=(low[2]+high[2])/2;pos[:,1]-=low[1]
  b=Document();d=b.doc;attrs={'POSITION':b.accessor(pos,'VEC3',bounds=True)}
  if len(m.normal)==len(pos):
   norm=np.asarray(m.normal,dtype=np.float32).copy();norm[:,0]*=-1
   if np.isfinite(norm).all():norm/=np.maximum(np.linalg.norm(norm,axis=1)[:,None],1e-10);attrs['NORMAL']=b.accessor(norm,'VEC3')
  if len(m.uv)==len(pos):attrs['TEXCOORD_0']=b.accessor(m.uv,'VEC2')
  if 'TEXCOORD_0' not in attrs:raise ValueError('缺失 UV')
  d['images']=[];d['textures']=[];d['materials']=[];d['meshes']=[];cache={};faces=np.asarray(m.face)[:,[0,2,1]];start=0;prims=[];textured=0
  gimm=p.with_suffix('.gim').read_text(errors='replace');mapped={int(i):int(j) for i,j in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"',gimm)}
  for i,part in enumerate(m.mesh or [(0,len(faces))]):
   count=part[1]
   if not count:continue
   k=mapped.get(i,i);tex,alpha,name=mats[k] if k<len(mats) else mats[0]
   mat={'name':name or p.stem,'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.95}}
   if tex:
    if tex not in cache:
     im=Image.open(tex).convert('RGBA');im.thumbnail((768,768));hasalpha=im.getchannel('A').getextrema()[0]<220 and (alpha>0 or re.search(r'zhiwu|tree|shu\d|shanhu|huapen|hua|plant|leaf|caoye',p.stem))
     stream=io.BytesIO()
     if hasalpha:im.save(stream,'PNG',compress_level=3);mime='image/png'
     else:im.convert('RGB').save(stream,'JPEG',quality=84);mime='image/jpeg'
     value=stream.getvalue();b.buf.extend(bytes(-len(b.buf)%4));view=len(d['bufferViews']);d['bufferViews'].append({'buffer':0,'byteOffset':len(b.buf),'byteLength':len(value)});b.buf.extend(value)
     idx=len(d['images']);d['images'].append({'bufferView':view,'mimeType':mime});d['textures'].append({'source':idx});cache[tex]=(idx,hasalpha)
    idx,hasalpha=cache[tex];mat['pbrMetallicRoughness']['baseColorTexture']={'index':idx};textured+=count
    if hasalpha:mat.update(alphaMode='MASK',alphaCutoff=.28)
   else:mat['pbrMetallicRoughness']['baseColorFactor']=[.48,.43,.34,1]
   matix=len(d['materials']);d['materials'].append(mat);prims.append({'attributes':attrs,'indices':b.accessor(faces[start:start+count].reshape(-1),'SCALAR','<u4'),'material':matix});start+=count
  if not prims or textured/max(1,len(faces))<.45:raise ValueError('有效贴图覆盖不足')
  d['meshes']=[{'name':p.stem,'primitives':prims}];d['nodes']=[{'name':p.stem,'mesh':0}];d['scenes'][0]['nodes']=[0];d['extras']={'source':source,'originalLayout':False};save_glb(d,b.buf,dest)
  row={'url':str(dest.relative_to(ROOT)),'source':source,'size':[round(float(v),3) for v in dims],'textureCoverage':round(textured/len(faces),3)};meta.write_text(json.dumps(row));PROPS[source]=row;return row
 except Exception as e:
  FAIL[source]=str(e)[:160];return None

def scan(row):
 try:
  root=ET.parse(SOURCE/row['path']).getroot();files={n.tag:n.get('Path','') for n in root.iter() if re.fullmatch(r'File_\d+',n.tag)}
  names={files.get('File_'+n.get('FilePathIndex',''),'') for n in root.iter('model')}
  direct=sorted({u for n in names if (u:=allowed(n))})
  children=sorted({source_path(v) for v in files.values() if v.lower().endswith('.scn') and (SOURCE/source_path(v)).is_file()})
  return row['path'],direct,children,''
 except Exception:return row['path'],[],[],'场景格式没有可读取的独立模型清单'

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: infos=list(pool.map(scan,ROWS))
by_source={p:(refs,children,error) for p,refs,children,error in infos}
# A source reference can point to an auxiliary SCN. Only inherit its identified objects.
def candidates(path,depth=0,seen=None):
 if depth>3:return set()
 seen=set() if seen is None else seen
 if path in seen:return set()
 seen.add(path);refs,children,_=by_source.get(path,([],[],''));result=set(refs)
 for child in children:result.update(candidates(child,depth+1,seen))
 return result

# Curated original layouts, using independently exported objects and a newly designed floor.
# Fields: id/title/category/source directory / named prop candidates / color design / floor shape.
CURATED=[
 ('spring-pavilion','春日繁花亭','节庆舞池','wuhui_chunji',['wh_chunji_zhiwu03','qrjwh_huapen07','wh_chunji_zhiwu11','whcj_zhiwu_07'],['#c4d8c6','#314c42','#a9cfb0','#e8ba82','#698c78'],'octagon','day'),
 ('winter-pavilion','冬夜烛光舞台','节庆舞池','wuhui_shengdan_01',['wuhui_shengdanzhuangshi04','wuhui_shengdanzhuangshi08','wuhui_lazhudeng03','wuhui_huahuan'],['#182c49','#536d7b','#b1c9d6','#f6d185','#d4e1eb'],'circle','night'),
 ('coral-pavilion','深海珊瑚月台','奇幻舞池','wuhui_heihu',['whhh_shanhu_zujian01','whhh_shanhu_zujian06','whhh_lideng_1','whhh_zhiwu01'],['#122c44','#173d54','#759db7','#a1f0dc','#325b86'],'octagon','underwater'),
 ('lantern-pavilion','流光花灯庭','节庆舞池','wuhui_chunjie_huadeng',['huadeng_jinyudeng01','huadeng_kongming01','huadeng_penzai_01','huadeng_pingfeng'],['#342032','#624236','#ad6042','#f8d47b','#b06d4c'],'square','night'),
 ('candy-pavilion','糖果云端派对','奇幻舞池','wuhui_tangguo_01',['whtg_tangguo01','whtg_mianhuatang01','whtg_qiqiu_02','whtg_canzhuo01'],['#e5bfd4','#8c7bab','#e3b0ca','#f9e6ae','#b997d4'],'circle','day'),
 ('sunset-pavilion','晚霞花园露台','户外舞池','wuhui_wanxia',['whwx_huapen','whwx_zhiwu03','wuhui_wanxia_deng01','whwx_qiuqian'],['#6a4c68','#71524e','#c47e76','#ffd59c','#a98588'],'octagon','sunset'),
 ('pumpkin-pavilion','南瓜灯影舞台','节庆舞池','wuhui_wanshengjie',['wanshengjie_nangua_001','wanshengjie_nangua_004','wanshengjie_nangua_tongyong','whwsj_canzhuo01'],['#281c38','#48354e','#8d5f6c','#ffc36a','#725278'],'octagon','night'),
 ('forest-pavilion','林间星语舞台','户外舞池','jinlin_tansuo',['jinlin_tansuo_tree01','jinlin_tansuo_tree03','jinlin_tansuo_deng','jinlin_tansuo_tree07'],['#122f32','#294b42','#73918a','#f2ce91','#40675b'],'circle','night'),
 ('herbarium-pavilion','草木温室舞台','户外舞池','caoyaoke',['caoyaoke_zhiwu07','caoyaoke_zhiwu01','caoyaoke_zhiwu02','caoyaoke_zhiwu02_1'],['#c5d4b5','#475c48','#a8bdaa','#efd5ac','#7b9777'],'square','day'),
 ('treasury-pavilion','鎏金珍藏宝庭','奇幻舞池','gulingge_baozang',['gulingge_bz_jinbi_01','gulingge_bz_jinbi','gulingge_jinbi','hudongbaoxiang'],['#3a2a29','#6d5337','#be9c5f','#ffe2a0','#977442'],'octagon','night'),
 ('tea-pavilion','茶话玫瑰厅','室内舞池','wuhui_lianxi',['wuhui_lianxi_zhuozi','wuhui_deng03','wuhui_lianxi_wujian_shu_01','wuhui_yizi'],['#5b4c53','#745a53','#b9a08b','#f5da9b','#9c7775'],'square','sunset'),
 ('market-pavilion','街巷灯火广场','户外舞池','duijiaoxiang_pc',['duijiaoxiang_ludeng','duijiaoxiangxinzeng_ludeng','tuicheshangdian_1','duijiaoxiang_ludeng2'],['#353044','#574b55','#a28c82','#f6c17d','#827783'],'octagon','night'),
]
venues=[]
for vid,title,category,folder,names,colors,shape,sky in CURATED:
 roots=[SOURCE/'levelsets'/folder,*[p/'levelsets'/folder for p in SOURCE.glob('res_dlc*')]]
 props=[]
 for name in names:
  files=sorted({p.relative_to(SOURCE).as_posix() for root in roots if root.is_dir() for p in root.rglob(name+'.mesh')})
  match=next((v for f in files if (v:=convert(f))),None)
  if match and match['source'] not in {p['source'] for p in props}:props.append(match)
 if len(props)<2:
  for root in roots:
   if not root.is_dir():continue
   for p in root.rglob('*.mesh'):
    src=allowed(p.relative_to(SOURCE).with_suffix('.gim').as_posix())
    if not src or src in {v['source'] for v in props}:continue
    v=convert(src)
    if v:props.append(v)
    if len(props)>=2:break
   if len(props)>=2:break
 if len(props)<2:print('CURATED SKIP',vid,len(props),flush=True);continue
 venues.append({'id':vid,'title':title,'category':category,'description':'以本地独立道具与新设计的'+('圆形' if shape=='circle' else '八角形' if shape=='octagon' else '方形')+'地坪布置的原创舞池。','origin':[0,0,0],'layout':'decorated-pavilion','sourceFolder':folder,'sourceProps':[v['url'] for v in props],'props':props,'background':colors[0],'theme':{'background':colors[0],'ground':colors[1],'floor':colors[2],'accent':colors[3],'edge':colors[4],'shape':shape,'sky':sky},'roamRadius':65,'preview':'local/venue-previews/'+vid+'.webp'})
 print('CURATED',vid,len(props),flush=True)

all_candidates={r['path']:candidates(r['path']) for r in ROWS};freq=collections.Counter(v for refs in all_candidates.values() for v in refs)
# Process main scenes first, then auxiliary records. Reuse exported objects where possible.
rank=lambda v,folder: (18 if folder in Path(v).parts else 0)+(12 if v in PROPS else 0)+(7 if re.search(r'zhiwu|huapen|shanhu|tree\d|deng|zhuo|yizi|nangua|baoxiang|jieri|tangguo|liwu|shitou|book|prop|baijian|zhuangshi',Path(v).stem,re.I) else 0)+min(7,math.log1p(freq[v])*2)
results={};attempt={};ordered=sorted(ROWS,key=lambda r:(not bool(r['ids']),-len(all_candidates[r['path']]),r['path']))
for i,row in enumerate(ordered):
 path=row['path'];refs=all_candidates[path];folder=Path(path).parent.name;chosen=[]
 for src in sorted(refs,key=lambda p:(-rank(p,folder),p))[:10]:
  v=convert(src)
  if v:chosen.append(v)
  if len(chosen)>=2:break
 if chosen:
  eid='exhibit-'+hashlib.sha1(path.encode()).hexdigest()[:12]
  theme=next((v['theme'] for v in venues if v['sourceFolder'] in path),None)
  if not theme:
   if re.search(r'jinlin|forest|caoyao|haige|garden',path):theme={'background':'#1f403d','ground':'#344d43','floor':'#8b9e8c','accent':'#e1ce95','edge':'#496b59','shape':'octagon','sky':'night'}
   elif re.search(r'heihu|lake|water',path):theme={'background':'#182f49','ground':'#284858','floor':'#759bb1','accent':'#a6e5de','edge':'#45738d','shape':'octagon','sky':'underwater'}
   else:theme={'background':'#454156','ground':'#4b453e','floor':'#b8aa96','accent':'#ead2a0','edge':'#766852','shape':'octagon','sky':'night'}
  results[eid]={'id':eid,'title':row['title']+' · 素材漫游','source':path,'layout':'asset-exhibit','origin':[0,0,0],'roamRadius':54,'theme':theme,'background':theme['background'],'props':chosen}
  attempt[path]={'id':eid,'status':'ready','props':len(chosen),'references':len(refs)}
 else:attempt[path]={'status':'unavailable','references':len(refs),'reason':'独立物件未通过模型或贴图检查' if refs else (by_source[path][2] or '未找到本地可用的独立三维物件')}
 if (i+1)%100==0:print('SCAN',i+1,'ready',len(results),'props',len(PROPS),'failed',len(FAIL),flush=True)

out={'stats':{'attempted':len(attempt),'ready':len(results),'primaryReady':sum(1 for row in ROWS if row['ids'] and attempt[row['path']]['status']=='ready'),'auxiliaryReady':sum(1 for row in ROWS if not row['ids'] and attempt[row['path']]['status']=='ready'),'props':len(PROPS),'venues':len(venues)},'attempts':attempt,'exhibits':results}
(ROOT/'local/scene-exhibits.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
vp=ROOT/'local/ballroom-venues.json';existing=[r for r in json.loads(vp.read_text()) if r.get('layout')!='decorated-pavilion'];vp.write_text(json.dumps(existing+venues,ensure_ascii=False,indent=2)+'\n')
(OUT/'conversion-audit.json').write_text(json.dumps({'stats':out['stats'],'failed':FAIL},ensure_ascii=False,indent=2)+'\n')
print('FINISH',out['stats'],flush=True)
