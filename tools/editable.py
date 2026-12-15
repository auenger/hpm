"""Export source meshes with their original bind matrices / weights and lossless editable textures."""
import argparse
import concurrent.futures
from functools import lru_cache
import hashlib
import json
import os
import re
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

import numpy as np
import texture2ddecoder
from PIL import Image

sys.path.insert(0,str(Path(__file__).resolve().parent/'neox'))
from core.mesh_loader.parsers import MeshParser1,MeshParser2,MeshParser3,MeshParser4,MeshParser5
from core.npk.neox_anim import Skeleton

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'originals'
DEST=ROOT/'editable'
FLIP=np.diag([-1.,1.,1.,1.])
BLOCKS=[(4,4),(5,4),(5,5),(6,5),(6,6),(8,5),(8,6),(8,8),(10,5),(10,6),(10,8),(10,10),(12,10),(12,12)]
def texture(p):
    out=(DEST/'textures'/p.relative_to(SOURCE)).with_suffix('.png')
    if out.exists() and out.stat().st_mtime>=p.stat().st_mtime:return out
    data=p.read_bytes()
    if data[:8]==b'\xabKTX 11\xbb':
        fmt,_,w,h=struct.unpack_from('<4I',data,28)
        pos=68+struct.unpack_from('<I',data,60)[0]
        bx,by=BLOCKS[fmt-(0x93d0 if fmt>=0x93d0 else 0x93b0)]
        rgba=texture2ddecoder.decode_astc(data[pos:],w,h,bx,by)
        im=Image.frombytes('RGBA',(w,h),rgba,'raw','BGRA')
    else:
        im=Image.open(p).convert('RGBA')
    out.parent.mkdir(exist_ok=True,parents=True)
    tmp=out.with_name(out.name+str(os.getpid())+'.tmp')
    im.save(tmp,'PNG',compress_level=1)
    tmp.replace(out);return out

def model(p):
    raw=p.read_bytes();last=''
    for parser in [MeshParser3,MeshParser2,MeshParser1,MeshParser4,MeshParser5]:
        try:
            m=parser().parse(raw)
            faces=np.array(m.face)
            if not m.position or faces.size==0 or faces.min()<0 or faces.max()>=len(m.position):raise ValueError('invalid indices')
            return m
        except Exception as e:last=str(e)
    raise ValueError('mesh layout: '+last)

def save_glb(doc,buf,out):
    buf.extend(bytes(-len(buf)%4));doc['buffers']=[{'byteLength':len(buf)}]
    meta=json.dumps(doc,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    out.parent.mkdir(exist_ok=True,parents=True)
    tmp=out.with_suffix('.writing')
    with tmp.open('wb') as f:
        f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(buf),len(meta),b'JSON'));f.write(meta);f.write(struct.pack('<I4s',len(buf),b'BIN\0'));f.write(buf)
    tmp.replace(out)

class Document:
    def __init__(self):
        self.doc={'asset':{'version':'2.0','generator':'HPM editable archive'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'bufferViews':[],'accessors':[]}
        self.buf=bytearray()
    def accessor(self,values,kind,dtype='<f4',bounds=False):
        d=self.doc;a=np.ascontiguousarray(values,dtype=dtype)
        if not np.isfinite(a).all():raise ValueError('nonfinite values')
        self.buf.extend(bytes(-len(self.buf)%4))
        i=len(d['bufferViews']);d['bufferViews'].append({'buffer':0,'byteOffset':len(self.buf),'byteLength':a.nbytes});self.buf.extend(a.tobytes())
        ac={'bufferView':i,'componentType':{'<f4':5126,'<u2':5123,'<u4':5125}[dtype],'type':kind,'count':len(a)}
        if bounds:
            ac.update(min=a.reshape(len(a),-1).min(0).tolist(),max=a.reshape(len(a),-1).max(0).tolist())
        d['accessors'].append(ac);return len(d['accessors'])-1

@lru_cache(maxsize=2)
def player_bind(sex):
    suffix,name=('male','nanzhu001') if sex=='boy' else ('female','nvzhu004')
    base=SOURCE/'model/character'/suffix/name/(name+'_fenli.mesh')
    m=model(base)
    return dict(zip(m.bone_name,FLIP@np.array(m.bone_matrix).transpose(0,2,1)@FLIP))

def mesh_glb(p):
    out=(DEST/'models'/p.relative_to(SOURCE)).with_suffix('.glb')
    mtg=p.with_suffix('.mtg')
    if out.exists() and out.stat().st_mtime>=max(Path(__file__).stat().st_mtime,p.stat().st_mtime,mtg.stat().st_mtime if mtg.exists() else 0):return
    m=model(p);builder=Document();d=builder.doc
    position=np.array(m.position,dtype=float);position[:,0]*=-1
    attr={'POSITION':builder.accessor(position,'VEC3',bounds=True)}
    if len(m.normal)==len(position):
        n=np.array(m.normal);n[:,0]*=-1
        bad=~np.isfinite(n).all(1)
        if bad.any():
            ff=np.asarray(m.face)[:,[0,2,1]];tri=position[ff]
            fn=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);summed=np.zeros_like(n)
            for column in ff.T:np.add.at(summed,column,fn)
            n[bad]=summed[bad];d.setdefault('extras',{})['recomputedNormals']=int(bad.sum())
        n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-12);attr['NORMAL']=builder.accessor(n,'VEC3')
    if len(m.uv)==len(position):attr['TEXCOORD_0']=builder.accessor(m.uv,'VEC2')
    for i,uv in enumerate(getattr(m,'extra_uvs',[]),1):attr['TEXCOORD_'+str(i)]=builder.accessor(uv,'VEC2')
    for i,col in enumerate(getattr(m,'color_layers',[])):
        # The engine often uses these values as masks rather than a diffuse multiplier.
        attr['_NEOX_COLOR_'+str(i)]=builder.accessor(col.astype(float)/255.,'VEC4')
    d['nodes'].append({'name':p.stem,'mesh':0});scene=d['scenes'][0]['nodes'];scene.append(0)
    if m.has_bones:
        cnt=len(m.bone_name);parent=np.array(m.bone_parent,dtype=int)
        worlds=FLIP@np.array(m.bone_matrix).transpose(0,2,1)@FLIP
        if len(worlds)!=cnt or len(parent)!=cnt or np.any(parent>=cnt):raise ValueError('invalid skeleton')
        valid=np.isfinite(worlds).all(axis=(1,2))
        valid[valid]=np.abs(np.linalg.det(worlds[valid]))>1e-12
        if not valid.all():
            sex=next((v for v in ('boy','girl') if v in p.parts),None)
            reference=dict(player_bind(sex)) if sex else {}
            if p.with_suffix('.skeleton').exists():
                from core.npk.neox_anim import quaternion_matrices
                sk=Skeleton(p.with_suffix('.skeleton').read_bytes())
                local=np.tile(np.eye(4),(len(sk.parents),1,1));local[:,:3,:3]=quaternion_matrices(sk.rotations)*sk.scales[:,None,:];local[:,:3,3]=sk.positions
                for j,par in enumerate(sk.parents):
                    if 0<=par<j:local[j]=local[par]@local[j]
                reference.update({n.lower().replace(' ','_'):FLIP@v@FLIP for n,v in zip(sk.bone_names,local)})
            fixes={}
            used={int(b) for bones,weights in zip(m.vertex_bone,m.vertex_weight) for b,w in zip(bones,weights) if w>1e-6}
            for idx in np.flatnonzero(~valid):
                name=m.bone_name[idx]
                if name in reference and np.isfinite(reference[name]).all() and abs(np.linalg.det(reference[name]))>1e-12:
                    worlds[idx]=reference[name];fixes[name]='matching player bind matrix'
                elif idx not in used:
                    ancestor=int(parent[idx]);seen={idx}
                    while ancestor>=0 and ancestor not in seen and not valid[ancestor]:
                        seen.add(ancestor);ancestor=int(parent[ancestor])
                    worlds[idx]=worlds[ancestor] if ancestor>=0 and valid[ancestor] else np.eye(4)
                    fixes[name]='unused joint, inherited rest pose'
                elif np.isfinite(worlds[idx]).all():
                    # A collapsed scale cannot be inverted for glTF skinning. Retain the
                    # original translation and the usable rotation axes in this derivative.
                    u,singular,vt=np.linalg.svd(worlds[idx,:3,:3]);singular[singular<1e-6]=1
                    worlds[idx,:3,:3]=u@np.diag(singular)@vt
                    worlds[idx,3]=[0,0,0,1];fixes[name]='singular bind scale reconstructed'
                else:raise ValueError('invalid bind matrix for weighted joint '+name)
            d.setdefault('extras',{})['recoveredBindMatrices']=fixes
        inv=np.linalg.inv(worlds);j=np.array(m.vertex_bone,dtype=int);w=np.asarray(m.vertex_weight,dtype=float)
        if j.shape != (len(position),4) or w.shape!=j.shape:raise ValueError('missing vertex weights')
        if not np.isfinite(w).all():
            d.setdefault('extras',{})['nonFiniteWeights']=int((~np.isfinite(w)).sum());w=np.nan_to_num(w,nan=0,posinf=0,neginf=0)
        invalid=(j<0)|(j>=cnt)
        if np.any((w>1e-5)&invalid):raise ValueError('weighted invalid joint')
        j[invalid]=0;w=np.maximum(0,w);total=w.sum(1);zero=total<1e-8
        root_index=next(i for i,parent_id in enumerate(parent) if parent_id<0)
        w[zero]=[1,0,0,0];j[zero,0]=root_index;w/=w.sum(1)[:,None]
        attr.update(JOINTS_0=builder.accessor(j,'VEC4','<u2'),WEIGHTS_0=builder.accessor(w,'VEC4'))
        for i,name in enumerate(m.bone_name):
            mat=worlds[i] if parent[i]<0 else inv[parent[i]]@worlds[i]
            d['nodes'].append({'name':name,'matrix':mat.T.ravel().tolist()})
        for i,par in enumerate(parent):
            if par<0:scene.append(i+1)
            else:d['nodes'][int(par)+1].setdefault('children',[]).append(i+1)
        skin={'joints':list(range(1,cnt+1)),'inverseBindMatrices':builder.accessor(inv.transpose(0,2,1).reshape(cnt,16),'MAT4')}
        if len(scene)==2:skin['skeleton']=scene[1]
        d['skins']=[skin];d['nodes'][0]['skin']=0
    materials=[]
    if mtg.exists():
        try: materials=ET.fromstring(mtg.read_bytes()).findall('.//Material')
        except ET.ParseError:pass
    gim=p.with_suffix('.gim');mapped={}
    if gim.exists():
        text=gim.read_bytes().decode('utf8','replace')
        mapped={int(i):int(j) for i,j in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"',text)}
    d['materials']=[];primitives=[];f=np.asarray(m.face)[:,[0,2,1]];start=0
    for i,part in enumerate(m.mesh or [(0,len(f),0,0)]):
        count=part[1]
        if not count:continue
        mi=mapped.get(i,i);mat=materials[mi] if 0<=mi<len(materials) else None
        info={'name':mat.get('Name',p.stem) if mat is not None else p.stem,'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':1}}
        if mat is not None:
            tex=mat.find('./ParamTable/Tex0')
            if tex is not None:
                rel=Path(tex.get('Value','').replace(chr(92),'/').lower())
                if rel.name and not rel.is_absolute() and '..' not in rel.parts:
                    native=SOURCE/rel
                    src=next((q for q in (native,native.with_suffix('.astc')) if q.is_file()),native)
                    if src.is_file():
                        png=texture(src);n=len(d.setdefault('images',[]));d['images'].append({'uri':quote(os.path.relpath(png,out.parent),safe='/.' )});d.setdefault('textures',[]).append({'source':n})
                        info['pbrMetallicRoughness']['baseColorTexture']={'index':n}
        idx=builder.accessor(f[start:start+count].reshape(-1),'SCALAR','<u4');start+=count
        primitives.append({'attributes':attr,'indices':idx,'material':len(d['materials'])});d['materials'].append(info)
    if start!=len(f):raise ValueError('submesh face count')
    d['meshes']=[{'name':p.stem,'primitives':primitives}];save_glb(d,builder.buf,out)

def export(p):
    try:
        if p.suffix=='.mesh':mesh_glb(p)
        elif p.suffix=='.astc':texture(p)
        else:
            out=(DEST/'skeletons'/p.relative_to(SOURCE)).with_suffix('.json')
            if out.exists() and out.stat().st_mtime>=p.stat().st_mtime:return
            s=Skeleton(p.read_bytes())
            bones=[dict(name=n,parent=int(parent),translation=t.tolist(),rotation_xyzw=q.tolist(),scale=sc.tolist()) for n,parent,t,q,sc in zip(s.bone_names,s.parents,s.positions,s.rotations,s.scales)]
            out.parent.mkdir(exist_ok=True,parents=True);out.write_text(json.dumps({'name':s.name,'source':str(p.relative_to(SOURCE)),'bones':bones}).replace('NaN','null').replace('-Infinity','null').replace('Infinity','null'))
    except Exception as e:return [str(p.relative_to(SOURCE)),str(e)]

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--jobs',default=4,type=int);args=ap.parse_args()
    dirs=['model/character','model/items','model/monster','model/partner','model/canon','model/original']
    files=[p for directory in dirs for p in (SOURCE/directory).rglob('*') if p.suffix in ('.mesh','.astc','.skeleton')]
    print('files',len(files),flush=True);errors=[]
    with concurrent.futures.ProcessPoolExecutor(args.jobs) as pool:
        for i,res in enumerate(pool.map(export,files,chunksize=16)):
            if res:errors.append(res)
            if i%2000==0:print(i,'unconverted',len(errors),flush=True)
    DEST.mkdir(exist_ok=True);(DEST/'unconverted.json').write_text(json.dumps(errors,ensure_ascii=False))
    print('complete',len(files),len(errors),flush=True)
