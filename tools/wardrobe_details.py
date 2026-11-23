"""Resolve face components, native wand effects and fantastic-beast models."""
from dressing_catalog import *
from editable import texture,mesh_glb
from PIL import ImageDraw
catalog=json.loads((ROOT/'wear-catalog.js').read_text().split('=',1)[1].split(';window.wearSockets')[0])
faces={};patch={};beasts=[];fx={};audit=[];eyes={};makeup={};urls={}
def asset(g):
    if not g:return ''
    p=Path(g)
    if (SOURCE/p.with_suffix('.mesh')).exists() and not (DEST/'models'/p.with_suffix('.glb')).exists():mesh_glb(SOURCE/p.with_suffix('.mesh'))
    return meshkey(str(p))[0]
def image_key(raw):
    p=SOURCE/raw
    return texkey(texture(p)) if p.exists() else ''
def photo(r):
    dest=DEST/'portraits'/(r['id']+'.webp')
    if not dest.exists():
        glb_url=web.get(r['m'])
        if not glb_url:return ''
        p=(SOURCE/Path(glb_url).relative_to('editable/models')).with_suffix('.mesh');m=model(p)
        pos=np.array(m.position);pts=pos[:,[0,1]].copy();pts[:,0]*=-1;pts[:,1]*=-1
        pts=(pts-pts.min(0))*140/max(np.ptp(pts,axis=0))
        pts+=([80,80]-pts.max(0)/2);tri=np.array(m.face);uv=np.asarray(m.uv)
        tex=web.get(next(iter(r['t']),''));cols=np.tile([151,122,104],(len(tri),1))
        if tex and len(uv)==len(pts):
            im=np.asarray(Image.open(ROOT/tex).convert('RGB'));st=(uv[tri].mean(1)%1)*[im.shape[1]-1,im.shape[0]-1];cols=im[st[:,1].astype(int),st[:,0].astype(int)]
        im=Image.new('RGBA',(160,160));draw=ImageDraw.Draw(im)
        for i in np.argsort(pos[tri,2].mean(1)):draw.polygon(list(map(tuple,pts[tri[i]])),fill=tuple(cols[i]))
        dest.parent.mkdir(exist_ok=True);im.save(dest)
    return str(dest.relative_to(ROOT))
web=json.loads((ROOT/'theme/wear-http.js').read_text().split('=',1)[1].rstrip(';'))
for r in catalog:
    p=Path(r['g']);slot=r['s']
    if slot in (1,2) and r['n']=='外观':
        icon=art.get('image/face/faces/'+p.stem+'_192.astc') or photo(r)
        if icon:patch[r['id']]={'i':icon,'n':('发型' if slot==1 else '脸型')+' · '+p.stem.split('_',2)[-1].replace('_',' / ')}
face_dirs={SOURCE/Path(r['g']).parent for r in catalog if r['s']==2}
face_dirs.update(p for p in (SOURCE/'model/character/appearance').glob('*/high/body/*') if p.is_dir())
for folder in sorted(face_dirs):
    parts={}
    for role,pattern in [('left','*_eye_l_*.gim'),('right','*_eye_r_*.gim'),('brow','*_eyebrow_*.gim')]:
        f=next(iter(sorted(folder.glob(pattern))),None)
        if f:parts[role]=asset(str(f.relative_to(SOURCE)))
    faces[str(folder.relative_to(SOURCE))]=parts
for p in (SOURCE/'model/texture/eye').glob('eye_*/*.astc'):
    if re.fullmatch(r'eye_\d+(_rs_\d+)?',p.stem):eyes[p.stem]=image_key(p.relative_to(SOURCE))
I=table('item')
for s,n,field in [(26,'face_eyebrow','eyebrow_color'),(18,'face_eyecolor','eye_color'),(22,'face_eyetype','eye_mask_mat')]:
    tt=table(n)
    for k,r in I.items():
        if r.get('type')!=200 or r.get('sub_type')!=s:continue
        cfg=tt.get(str(r.get('mini_type')),{})
        if field not in cfg:continue
        ico=art.get(str(Path(r.get('icon_path') or '_').with_suffix('.astc')))
        if not ico:continue
        im=Image.open(ROOT/ico).convert('RGBA').resize((64,64));a=np.asarray(im)[18:46,18:46].reshape(-1,4)
        a=a[a[:,3]>160,:3].astype(float)
        if not len(a):continue
        chroma=a.max(1)-a.min(1);c=a[chroma>=np.percentile(chroma,65)].mean(0).astype(int)
        makeup[k]={'index':cfg[field],'color':'#%02x%02x%02x'%tuple(c),'icon':ico}
C=table('character')
for k,v in table('beasts_list').items():
    g=C[str(v['model_id'])]['model_file'];m=asset(g);it=I.get(k,{})
    beasts.append(dict(id='beast'+k,n=label(it.get('name')) or v['name'],g=g,m=m,t=[],b=[v['shoulder_socket']] if v.get('shoulder_socket') else [],s=104,sex=3,i=art.get(str(Path(it.get('icon_path') or '_').with_suffix('.astc')),''),p=it.get('collection_point',0),r=it.get('rarity',4),d=v['desc'],tags=['神奇动物'],anim=v.get('shoulder_idle_anim','')))
def parsexml(p):
    return ET.fromstring(p.read_bytes().decode('gb18030','replace').lstrip('\ufeff'))
def parsefx(path):
    if path in fx:return
    layers=[];fx[path]=layers;p=SOURCE/path
    if not p.exists():return
    try:r=parsexml(p)
    except ET.ParseError:return
    for node in r.iter():
        if node.get('FxIgnore','').upper()=='TRUE':continue
        pos=list(map(float,node.get('PosOffset','0,0,0').split(',')));pos[0]*=-1
        if node.tag=='ShaderCtrl':
            frames=node.findall('.//fre_color_Keyframe/Frame') or node.findall('.//color_Keyframe/Frame')
            colors=[[float(f.get('Time','0')),[int(x) for x in f.get('Value').split(',')]] for f in frames if ',' in f.get('Value','')]
            if colors:layers.append(dict(shader=colors,life=float(node.get('FxLifeSpan','1'))))
        texturepath=node.get('Texture','').replace(chr(92),'/').lower()
        if texturepath:
            try:img=image_key(Path(texturepath).with_suffix('.astc'))
            except ValueError:img=''
            if img:
                col=node.find('./ColorFrame/*');rgba=[int(float(x)) for x in col.get('Value','255,255,255,255').split(',')] if col is not None else [255]*4
                layers.append(dict(t=img,pos=pos,c=rgba,life=float(node.get('FxLifeSpan','1')),delay=float(node.get('FxStartTime','0'))))
        g=node.get('ModelName','').replace(chr(92),'/').lower()
        if g and (SOURCE/g).is_file():
            try:m=asset(g)
            except (ValueError,ET.ParseError):m=''
            if m:layers.append(dict(m=m,pos=pos))
# Retain wand definitions even where the inventory does not directly name a wearable.
by_gim={v.get('gim'):v for v in woods.values()}
more=[];wid_for={};original={r['id']:r for r in catalog if r['s']==101}
for iid,item in I.items():
    if item.get('type')!=200 or item.get('sub_type')!=101:continue
    wid=str(wands.get(str(item.get('mini_type')),{}).get('wood',''))
    if wid not in woods:continue
    wid_for[iid]=wid
    if iid in original:continue
    w=woods[wid];g=w['gim']
    more.append(dict(id=iid,n=label(item.get('name')),s=101,sex=3,g=g,m=asset(g),t=[],b=['weapon'],i=art.get(str(Path(item.get('icon_path') or '_').with_suffix('.astc')),''),p=item.get('collection_point',0),r=item.get('rarity',3),d=label(item.get('desc')),tags=['魔杖']))
for wid,w in woods.items():
    if wid in wid_for.values():continue
    iid='wood'+wid;wid_for[iid]=wid;g=w['gim']
    more.append(dict(id=iid,n=label(w.get('name')),s=101,sex=3,g=g,m=asset(g),t=[],b=['weapon'],i=art.get(str(Path(w.get('ui_res') or '_').with_suffix('.astc')),''),p=0,r=3,d=label(w.get('introduce_str')),tags=['魔杖']))
catalog.extend(more)
for r in catalog:
    if r['s']!=101:continue
    wid=wid_for.get(r['id'],'');wood=woods.get(wid,by_gim.get(r['g'],{}))
    paths={};g=SOURCE/r['g'];socket_defs={}
    if g.exists():
        for tag in re.finditer(r'<Socket_\d+\s+([^>]+?)(?:/\s*>|>([\s\S]*?)</Socket_\d+>)',g.read_text(errors='replace')):
            props=dict(re.findall(r'(\w+)\s*=\s*"([^"]*)"',tag[1]));socket=props.get('Name','')
            if 'MatrixToBone' in props:
                mat=np.fromstring(props['MatrixToBone'],sep=',').reshape(4,4).T
                socket_defs[socket]=[props.get('BoneName','').replace(' ','_').lower(),(FLIP@mat@FLIP).T.flatten().round(6).tolist()]
            for path in re.findall(r'<Object\s+Name\s*=\s*"([^"]+\.sfx)"',tag[2] or ''):paths[path.replace(chr(92),'/').lower()]=socket
    if wood.get('gim_static_sfx'):paths[wood['gim_static_sfx']]=wood.get('gim_static_sfx_socket') or ''
    for path in [*paths,wood.get('attack_sfx'),wood.get('gim_static_gm_sfx')]:
        if path:parsefx(path)
    meta=dict(wood=wid,pose=wood.get('battle_idle_action',''),salute=wood.get('show_action',''),attack=wood.get('attack_sfx',''),effects=list(paths),effectSockets={p:socket_defs.get(k) for p,k in paths.items()})
    audit.append(dict(id=r['id'],name=r['n'],model=r['g'],mesh=r['m'],socket='weapon',ui=wood.get('sfx',''),static=list(paths),layers=sum(len(fx[p]) for p in paths),**meta))
    patch.setdefault(r['id'],{}).update(meta)
for k,params in makeup.items():
    st=I[k]['sub_type'];idx=str(params['index'])
    if st in (18,26):
        color_data=json.loads((SOURCE/'material_plus'/('eye_color_data.json' if st==18 else 'eyebrow_color_data.json')).read_text())
        if idx in color_data:params['color']='#%02x%02x%02x'%tuple(round(float(x)*255) for x in color_data[idx][2][:3])
    if st==18:
        raw=json.loads((SOURCE/'material_plus/eye_color_split_data.json').read_text()).get(idx)
        if raw:
            params['channels']=[raw[i][:3] for i in (13,22,31,40) if isinstance(raw[i],list)]
            params['color']='#%02x%02x%02x'%tuple(round(255*x) for x in raw[13][:3])
    if st==22:
        mask=json.loads((SOURCE/'material_plus/eye_mask_split_data.json').read_text()).get(idx,[])
        if len(mask)>10 and mask[10]:
            path=Path(mask[10].replace(chr(92),'/')).with_suffix('.astc');params['tex']=image_key(path)
        if len(mask)>12 and mask[12]:params['mask']=image_key(Path(mask[12].replace(chr(92),'/')).with_suffix('.astc'))
        if len(mask)>14 and mask[14]:
            params['pattern']=image_key(Path(mask[14].replace(chr(92),'/')).with_suffix('.astc'))
out=ROOT/'theme/wardrobe-details.js'
out.write_text('window.detailAssets='+json.dumps(dict(faces=faces,eyes=eyes,makeup=makeup,fx=fx,patch=patch),ensure_ascii=False,separators=(',',':'))+';wearItems.push(...'+json.dumps(more,ensure_ascii=False)+');for(const r of wearItems)Object.assign(r,detailAssets.patch[r.id]);window.beastItems='+json.dumps(beasts,ensure_ascii=False)+';wearItems.push(...beastItems);')
(DEST/'wand-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=1))
print(len(beasts),sum(bool(b['m']) for b in beasts),len(faces),len(audit),flush=True)

(DEST/'beasts.json').write_text(json.dumps(beasts,ensure_ascii=False))
