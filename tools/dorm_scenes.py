"""Assemble editable, self-contained dorm GLBs from NeoX meshes and SCN transforms."""
from editable import SOURCE, DEST, FLIP, Document, model, texture, save_glb
from pathlib import Path
import xml.etree.ElementTree as ET
import base64, io, re
import numpy as np
from PIL import Image

def assemble(house):
    builder=Document()
    doc=builder.doc
    for key in ('materials','images','textures','meshes'):
        doc[key]=[]
    used_meshes={}
    used_images={}
    def add_mesh(path,name,matrix):
        if path not in used_meshes:
            mesh=model(path)
            pos=np.array(mesh.position);pos[:,0]*=-1
            attr={'POSITION':builder.accessor(pos,'VEC3',bounds=True)}
            if len(mesh.uv)==len(pos):attr['TEXCOORD_0']=builder.accessor(mesh.uv,'VEC2')
            mats=ET.parse(path.with_suffix('.mtg')).findall('.//Material')
            indices=dict((int(i),int(v)) for i,v in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"',path.with_suffix('.gim').read_text(errors='replace')))
            faces=np.array(mesh.face)[:,[0,2,1]];start=0;prims=[]
            for i,part in enumerate(mesh.mesh or [(0,len(faces))]):
                count=part[1]
                if not count:continue
                mi=indices.get(i,i)
                mat=mats[mi] if mi<len(mats) else (mats[0] if mats else ET.Element("Material"))
                pbr={'metallicFactor':0,'roughnessFactor':1}
                info={'name':mat.get('Name',name),'doubleSided':True,'pbrMetallicRoughness':pbr}
                tex=mat.find('./ParamTable/Tex0')
                if tex is not None:
                    src=(SOURCE/tex.get('Value').replace(chr(92),'/').lower()).with_suffix('.astc')
                    if src.is_file():
                        if src not in used_images:
                            img=Image.open(texture(src));img.thumbnail((1536,1536));alpha=int((mat.find('RenderStates').get('AlphaRef','0') if mat.find('RenderStates') is not None else '0'))>0 and img.getchannel('A').getextrema()[0]<150
                            stream=io.BytesIO()
                            if alpha:img.save(stream,'PNG',compress_level=3)
                            else:img.convert('RGB').save(stream,'JPEG',quality=91)
                            builder.buf.extend(bytes(-len(builder.buf)%4));offset=len(builder.buf);data=stream.getvalue();builder.buf.extend(data)
                            view=len(doc['bufferViews']);doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)))
                            idx=len(doc['images']);doc['images'].append(dict(bufferView=view,mimeType='image/png' if alpha else 'image/jpeg',name=src.stem));doc['textures'].append({'source':idx});used_images[src]=(idx,alpha)
                        idx,alpha=used_images[src];pbr['baseColorTexture']={'index':idx}
                        if alpha:info.update(alphaMode='MASK',alphaCutoff=0.35)
                idx=len(doc['materials']);doc['materials'].append(info)
                prims.append(dict(attributes=attr,indices=builder.accessor(faces[start:start+count].reshape(-1),'SCALAR','<u4'),material=idx));start+=count
            used_meshes[path]=len(doc['meshes']);doc['meshes'].append(dict(name=path.stem,primitives=prims))
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=name,mesh=used_meshes[path],matrix=matrix.T.ravel().tolist(),extras={'source':str(path.relative_to(SOURCE))}))
    base=SOURCE/'levelsets_model/sushe_jiaju'
    for path in sorted((base/(house+'_new')).glob('*.mesh')):
        if re.search(r'qiang\d+_0?1$',path.stem):continue
        shell=np.diag([-1.,1.,-1.,1.])
        # This detail mesh shares the floor plane. Separate the coplanar surfaces.
        if path.stem=='sushe_silaitelin_chuanghu':shell[1,3]=.012
        add_mesh(path,path.stem,shell)
    source=SOURCE/'scene/sushe_new'/('sushe_'+house+'.scn')
    ents=ET.parse(source).find('.//Entities')
    files={n.tag:n.get('Path').replace(chr(92),'/') for n in ents.find('AllFiles')}
    for node in ents.findall('.//model'):
        key='File_'+node.get('FilePathIndex','')
        if key not in files:continue
        path=(SOURCE/files[key]).with_suffix('.mesh')
        if not path.exists() or not (path.stem.startswith('sushe_'+house) or path.stem==house+'_public' or path.stem.startswith(('sushe_tujian','sushe_board'))):continue
        mat=np.eye(4)
        if 'Rotation' in node.attrib:mat=np.fromstring(node.get('Rotation'),sep=',').reshape(4,4).T.copy()
        mat[:3,:3]@=np.diag(np.fromstring(node.get('Scale','1,1,1'),sep=','))
        mat[:3,3]=np.fromstring(node.get('Position','0,0,0'),sep=',')
        add_mesh(path,node.get('Name'),FLIP@mat@FLIP)
    out=DEST/'dorms'/(house+'.glb');doc['extras']={'scene':str(source.relative_to(SOURCE))};save_glb(doc,builder.buf,out)
    out.with_suffix('.js').write_text('window.deliverRoom("'+house+'","'+base64.b64encode(out.read_bytes()).decode()+'");')
    print(house,len(doc['nodes']),len(used_images),out.stat().st_size,flush=True)
if __name__=='__main__':
    for h in ('gelanfenduo','heqipaqi','lawenkelao','silaitelin'):assemble(h)
