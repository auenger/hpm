"""Join inventory icons and localized descriptions to game dress models and socket transforms."""
from editable import ROOT, SOURCE, DEST, FLIP, model
from pathlib import Path
from functools import lru_cache
from urllib.parse import unquote
import json, struct, hashlib, base64, re, io
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image

def table(name):return json.loads((ROOT/'configs'/(name+'.json')).read_text())
def jsrows(name):return json.loads((ROOT/name).read_text().split('=',1)[1].rstrip(';\n'))
art={a[0]:a[1] for f in ['gallery.js','updates.js'] for a in jsrows(f)}
labels={k:v.get('text_cn',k) for f in ('name_text_cn','language_text_cn','item_text_cn') for k,v in table(f).items()}
def label(k):return labels.get(k,k or '')
out=DEST/'wear';out.mkdir(exist_ok=True)
def emit(kind,path,data):
    key=kind+hashlib.sha1(str(path).encode()).hexdigest()[:16]
    (out/(key+'.js')).write_text('window.wearResource('+json.dumps(key)+','+json.dumps(data,separators=(',',':'))+');')
    return key
@lru_cache(None)
def texkey(p):
    if not p.is_file():return ''
    im=Image.open(p);im.thumbnail((1024,1024));b=io.BytesIO();im.save(b,'WEBP',quality=90,method=1)
    return emit('t',p,'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode())
@lru_cache(None)
def meshkey(gim):
    p=Path(gim);raw=SOURCE/p
    if not raw.is_file():return '',[]
    text=raw.read_text(errors='replace');match=re.search(r'\bMesh\s*=\s*"([^"]+)"',text)
    mesh=Path(match[1].replace(chr(92),'/').lower()) if match else p.with_suffix('.mesh')
    glb=(DEST/'models'/mesh).with_suffix('.glb')
    if not glb.is_file():return '',[]
    key,imgs=pack(glb)
    overrides=[]
    if p.with_suffix('.mtg')!=mesh.with_suffix('.mtg') and (SOURCE/p.with_suffix('.mtg')).exists():
        try:
            mats=ET.parse(SOURCE/p.with_suffix('.mtg')).findall('.//Material')
            mapping={int(i):int(j) for i,j in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"',text)}
            for i in range(len(imgs)):
                j=mapping.get(i,i);t=mats[j].find('./ParamTable/Tex0') if j<len(mats) else None
                overrides.append(texkey((DEST/'textures'/t.get('Value').replace(chr(92),'/').lower()).with_suffix('.png')) if t is not None else '')
        except ET.ParseError:pass
    return key,overrides
@lru_cache(None)
def pack(glb):
    b=glb.read_bytes();d=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]]);deps={}
    for img in d.get('images',[]):
        if 'uri' in img:deps[img['uri']]=texkey((glb.parent/unquote(img['uri'])).resolve())
    return emit('m',glb,[base64.b64encode(b).decode(),deps]),d.get('materials',[])
items=table('item');dress=table('role_dress');wands=table('wand');woods=table('wand_wood');catalog=[];seen=set()
def add(key,item,gim,slot,sex,opts,tex=''):
    if not gim:return
    icon=art.get(str(Path(item.get('icon_path') or '_').with_suffix('.astc')),'')
    modelid,overrides=meshkey(gim)
    if tex:
        tk=texkey((DEST/'textures'/tex).with_suffix('.png'))
        if tk:overrides=[tk,*overrides[1:]]
    name=label(item.get('name','')) or Path(gim).stem
    identity=(sex,slot,gim,tuple(overrides),name)
    if identity in seen:return
    seen.add(identity)
    catalog.append(dict(id=key,r=item.get("rarity",2),n=name,s=slot,sex=sex,g=gim,m=modelid,t=overrides,b=opts,i=icon,d=label(item.get('desc','')),p=item.get('collection_point',0),tags=[label(k) for k in item.get('item_tags',[])]))
if __name__=='__main__':
    for key,item in items.items():
        if item.get('type')!=200:continue
        st=item.get('sub_type');mini=str(item.get('mini_type'));d=dress.get(mini,{})
        if st==101:
            w=woods.get(str(wands.get(mini,{}).get('wood')),{})
            add(key,item,item.get('model_path') or w.get('gim'),101,3,['weapon'])
        elif st==103:add(key,item,item.get('model_path'),103,3,[])
        elif d and d.get('part')==st:
            add(key,item,d.get('model') or item.get('model_path'),st,d.get('sex',3),d.get('bind_params',[])[1:],d.get('model_tex'))
    for key,pet in table('pet_body').items():
        root=table('pet_root').get(key,{});item=items.get(str(root.get('pet_gift_item_id')),{});g=(pet.get('level_1') or [''])[0]
        if g.endswith('.gim'):add('pet'+key,item,g,103,3,[])
    sockets={}
    for sex,base in [('male','nanzhu001'),('female','nvzhu004')]:
        m=model(SOURCE/'model/character'/sex/base/(base+'_fenli.mesh'))
        bones=dict(zip(m.bone_name,np.array(m.bone_matrix).transpose(0,2,1)));sock={}
        text=(SOURCE/'model/character'/sex/(sex+'_fenli.gim')).read_text(errors='replace')
        for tag in re.findall(r'<Socket_\d+\s[^>]*>',text):
            a=dict(re.findall(r'(\w+)="([^"]*)"',tag));bone=a.get('BoneName','').lower().replace(' ','_')
            if bone in bones and 'MatrixToBone' in a:
                mat=FLIP@bones[bone]@np.fromstring(a['MatrixToBone'],sep=',').reshape(4,4).T@FLIP
                if a['Name']=='weapon':
                    from weapon_socket import weapon_bind
                    mat=weapon_bind(sex,np.fromstring(a['MatrixToBone'],sep=',').reshape(4,4).T)
                sock[a['Name']]=[bone,mat.T.flatten().round(7).tolist()]
        sockets[sex]=sock
    (ROOT/'wear-catalog.js').write_text('window.wearItems='+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+';window.wearSockets='+json.dumps(sockets,separators=(',',':'))+';')
    print(len(catalog),sum(bool(r['m']) for r in catalog),flush=True)
