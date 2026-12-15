"""Local-only conversion of the native ballroom SCN layout and meshes."""
from editable import ROOT, SOURCE, FLIP, Document, model, texture, save_glb
from pathlib import Path
import xml.etree.ElementTree as ET
import io, json, re
import numpy as np
from PIL import Image

OUT = ROOT / 'site/ballroom/scenes'

def export_scene(name, source=None):
    source = source or SOURCE / 'scene' / name / (name + '.scn')
    ents = ET.parse(source).find('.//Entities')
    files = {n.tag: n.get('Path').replace('\\', '/').lower() for n in ents.find('AllFiles')}
    builder = Document(); doc = builder.doc
    for key in ('materials', 'images', 'textures', 'meshes'): doc[key] = []
    mesh_cache, image_cache, missing, skipped = {}, {}, [], []
    def mesh_id(path):
        if path in mesh_cache: return mesh_cache[path]
        mats = ET.parse(path.with_suffix('.mtg')).findall('.//Material')
        if all(m.find("./ShaderMacro/*[@Key='FOGPLANE_ENABLE']") is not None for m in mats):
            mesh_cache[path] = None
            return None
        mesh = model(path); pos = np.asarray(mesh.position, dtype=float); pos[:,0] *= -1
        attrs = {'POSITION': builder.accessor(pos, 'VEC3', bounds=True)}
        if len(mesh.uv) == len(pos): attrs['TEXCOORD_0'] = builder.accessor(mesh.uv, 'VEC2')
        if len(mesh.normal) == len(pos):
            normals = np.asarray(mesh.normal, dtype=float); normals[:,0] *= -1
            if np.isfinite(normals).all():
                normals /= np.maximum(np.linalg.norm(normals, axis=1)[:,None], 1e-12)
                attrs['NORMAL'] = builder.accessor(normals, 'VEC3')
        indices = dict((int(i),int(v)) for i,v in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"', path.with_suffix('.gim').read_text(errors='replace')))
        faces = np.asarray(mesh.face)[:,[0,2,1]]; start = 0; prims = []
        for i, part in enumerate(mesh.mesh or [(0,len(faces))]):
            count = part[1]
            if not count: continue
            mi = indices.get(i,i); mat = mats[mi] if mi < len(mats) else mats[0]
            pbr = {'metallicFactor':0, 'roughnessFactor':1}
            info = {'name':mat.get('Name',path.stem), 'doubleSided':True, 'pbrMetallicRoughness':pbr}
            states = mat.find('RenderStates')
            mode = states.find('TransparentMode') if states is not None else None
            blend = mode is not None and mode.get('TransparentMode') == '2'
            tint = mat.find('./ParamTable/u_main_color')
            rgba = list(map(float, tint.get('Value').split(','))) if tint is not None else [1,1,1,1]
            if blend:
                rgba[3] *= int(states.get('AlphaVal','255'))/255
                info['alphaMode'] = 'BLEND'
            pbr['baseColorFactor'] = rgba
            tex = mat.find('./ParamTable/Tex0')
            if tex is not None and tex.get('Value'):
                src = (SOURCE / tex.get('Value').replace('\\','/').lower()).with_suffix('.astc')
                if src.is_file():
                    alpha = states is not None and int(states.get('AlphaRef','0')) > 0
                    cache_key = (src,alpha or blend)
                    if cache_key not in image_cache:
                        img = Image.open(texture(src)); img.thumbnail((1536,1536))
                        stream = io.BytesIO()
                        if alpha or blend: img.save(stream, 'PNG', compress_level=6)
                        else: img.convert('RGB').save(stream, 'JPEG', quality=88)
                        data = stream.getvalue(); builder.buf.extend(bytes(-len(builder.buf)%4))
                        view = len(doc['bufferViews']); doc['bufferViews'].append(dict(buffer=0,byteOffset=len(builder.buf),byteLength=len(data))); builder.buf.extend(data)
                        idx = len(doc['images']); doc['images'].append(dict(bufferView=view,mimeType='image/png' if alpha or blend else 'image/jpeg',name=src.stem)); doc['textures'].append({'source':idx}); image_cache[cache_key] = idx
                    pbr['baseColorTexture'] = {'index':image_cache[cache_key]}
                    if alpha: info.update(alphaMode='MASK',alphaCutoff=.35)
                else: missing.append(str(src.relative_to(SOURCE)))
            material = len(doc['materials']); doc['materials'].append(info)
            prims.append(dict(attributes=attrs,indices=builder.accessor(faces[start:start+count].reshape(-1),'SCALAR','<u4'),material=material)); start += count
        mesh_cache[path] = len(doc['meshes']); doc['meshes'].append(dict(name=path.stem,primitives=prims))
        return mesh_cache[path]
    for node in ents.findall('.//model'):
        raw = files.get('File_'+node.get('FilePathIndex',''))
        if not raw: continue
        path = (SOURCE/raw).with_suffix('.mesh')
        if re.search(r'(?:_col|_xunlu|_kqq|pengzhuang)',path.stem+' '+node.get('Name','')) or node.get('Visible') == 'false':
            skipped.append(raw); continue
        if not path.exists(): missing.append(raw); continue
        mesh = mesh_id(path)
        if mesh is None: skipped.append(raw); continue
        matrix = np.eye(4)
        if 'Rotation' in node.attrib: matrix = np.fromstring(node.get('Rotation'),sep=',').reshape(4,4).T.copy()
        matrix[:3,:3] @= np.diag(np.fromstring(node.get('Scale','1,1,1'),sep=','))
        matrix[:3,3] = np.fromstring(node.get('Position','0,0,0'),sep=',')
        matrix = FLIP @ matrix @ FLIP
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=node.get('Name'),mesh=mesh,matrix=matrix.T.ravel().tolist(),extras={'source':raw}))
    doc['extras'] = {'source':str(source.relative_to(SOURCE)), 'nativeInstances':len(doc['nodes']), 'coordinateConversion':'reflect X, preserve native scene transforms'}
    path = OUT/(name+'.glb'); save_glb(doc,builder.buf,path)
    if path.stat().st_size >= 25*1024*1024: raise ValueError('Scene exceeds Pages file size: '+name)
    report = dict(scene=name,instances=len(doc['nodes']),meshes=len(mesh_cache),textures=len(image_cache),missing=sorted(set(missing)),skipped=sorted(set(skipped)),bytes=path.stat().st_size)
    print(json.dumps(report,ensure_ascii=False),flush=True); return report

if __name__ == '__main__':
    reports = [export_scene(name) for name in ['wuhui_01','wuhui_xingkong']]
    (ROOT/'release-build/ballroom-scene-audit.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2))
