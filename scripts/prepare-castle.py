"""Build the two local Hogwarts layouts with shared static meshes and textures."""
import hashlib
import json
import re
import struct
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from editable import Document, FLIP, ROOT, SOURCE, model, save_glb, texture
import numpy as np
from PIL import Image

OUT = ROOT / 'release-build/castle'
OUT.mkdir(parents=True, exist_ok=True)
# The Web sky and water use simplified materials. Exclude native sky-effect
# shells, invisible collision volumes and pathfinding helpers from drawing.
HELPER = re.compile(r'(^|_)(?:col\d*|walkcol|xunlu|sky|yun\d*|sun|guadian)(_|$)|pengzhuang')


def native(value):
    return SOURCE / value.lower().replace('\\', '/')


def key(path):
    return hashlib.sha1(path.relative_to(SOURCE).as_posix().encode()).hexdigest()[:16]


@lru_cache(None)
def image_file(src, allow_alpha):
    with Image.open(texture(src)) as im:
        im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        alpha = allow_alpha and im.convert('RGBA').getchannel('A').getextrema()[0] < 245
        name = key(src) + ('.png' if alpha else '.jpg')
        im.convert('RGBA' if alpha else 'RGB').save(OUT / name, quality=88)
    return name, alpha


@lru_cache(None)
def emission_mask(src):
    with Image.open(texture(src)) as im:
        alpha = im.convert('RGBA').getchannel('A')
        low, high = alpha.getextrema()
        if low == high:
            return None
        alpha.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        # glTF emissive textures are sampled as sRGB. Preserve the linear mask.
        name = key(src) + '-emission.png'
        alpha.point(lambda x: round(255 * (x/255)**(1/2.2))).save(OUT/name)
        return name


def scene_lighting(scene, source):
    lamps = []
    for light in scene.findall('Lights/light'):
        if light.get('Enable') != 'true' or light.get('Type') != '1':
            continue
        distance, power = float(light.get('Range')), float(light.get('Intensity'))
        x, y, z = map(float, light.get('Position').split(','))
        if 0 < distance <= 300 and power > 0 and (not source.stem.startswith('huogewozi') or y > -18):
            rgb = list(map(float, light.find('Diffuse/Key_0').get('Color').split(',')))[:3]
            lamps.append(dict(position=[-x,y,z], color=rgb, distance=distance, intensity=power))
    probe_dir = source.parent / (source.stem + '_content') / 'probe'
    probe = next(iter(sorted(probe_dir.glob('*.cube'))), None)
    if probe is None:
        return dict(lamps=lamps, probe=[])
    raw = probe.read_bytes()
    header = struct.unpack_from('<31I',raw,4)
    height, width, levels = header[2], header[3], header[6]
    half_float = header[20] == 113  # D3DFMT_A16B16G16R16F
    if raw[:4] != b'DDS ' or not (half_float or header[21:26] == (32,255,65280,16711680,4278190080)):
        raise ValueError(f'Unsupported DDS reflection probe: {probe}')
    stride = sum((8 if half_float else 4) * max(1,width >> i) * max(1,height >> i) for i in range(levels))
    faces = []
    for i in range(6):
        offset = 128 + i*stride
        if half_float:
            rgb = np.frombuffer(raw, '<f2', width*height*4, offset).reshape(height,width,4)[:,:,:3].astype(float)
            face = Image.fromarray((255*np.clip(rgb,0,1)**(1/2.2)).astype('uint8'))
        else:
            face = Image.frombytes('RGBA',(width,height),raw[offset:offset+4*width*height])
        name = f'{source.stem}-probe-{i}.jpg'
        face.convert('RGB').save(OUT/name,quality=95)
        faces.append(name)
    return dict(lamps=lamps, probe=faces)


@lru_cache(None)
def export_mesh(path, native_materials=False):
    mesh = model(path.with_suffix('.mesh'))
    builder = Document()
    doc = builder.doc
    pos = np.array(mesh.position)
    pos[:, 0] *= -1
    attrs = {'POSITION': builder.accessor(pos, 'VEC3', bounds=True)}
    normals = np.array(mesh.normal)
    if normals.shape == pos.shape and np.isfinite(normals).all():
        normals[:, 0] *= -1
        normals /= np.maximum(np.linalg.norm(normals, axis=1)[:, None], 1e-10)
        attrs['NORMAL'] = builder.accessor(normals, 'VEC3')
    for i, uv in enumerate([mesh.uv, *mesh.extra_uvs[:1]]):
        if len(uv) == len(pos) and np.isfinite(uv).all():
            attrs['TEXCOORD_' + str(i)] = builder.accessor(uv, 'VEC2')
    materials = ET.parse(path.with_suffix('.mtg')).findall('.//Material')
    mapping = {int(i): int(j) for i, j in re.findall(r'<Sub(\d+)\s[^>]*?MtlIdx="(\d+)"', path.read_text(errors='replace'))}
    faces = np.asarray(mesh.face)[:, [0, 2, 1]]
    start = 0
    prims = []
    for i, part in enumerate(mesh.mesh or [(0, len(faces))]):
        count = part[1]
        if not count:
            continue
        mat = materials[mapping.get(i, i) % len(materials)]
        pbr = {'metallicFactor': 0, 'roughnessFactor': 1}
        info = {'name': mat.get('Name'), 'doubleSided': True, 'pbrMetallicRoughness': pbr}
        tex = next((t for t in ('Tex0', 'DiffuseMap') if mat.find('./ParamTable/' + t) is not None), None)
        technique = mat.find('Technique')
        if native_materials and not tex and technique is not None and 'emission.fx' in technique.get('TechName',''):
            if mat.find('./ParamTable/Tex1') is not None:
                tex = 'Tex1'
        unlit = technique is not None and technique.get('TechName', '').lower().endswith('only_texture.fx::tshader')
        blend = mat.find("./RenderStates/TransparentMode[@TransparentMode='2']") is not None
        if unlit:
            info['extensions'] = {'KHR_materials_unlit': {}}
            doc['extensionsUsed'] = ['KHR_materials_unlit']
        water = 'shuimian' in path.stem
        if water:
            pbr['baseColorFactor'] = [.024, .086, .104, 1]
            normal = mat.find('./ParamTable/NormalMap1')
            if normal is not None:
                src = native(normal.get('Value')).with_suffix('.astc')
                if src.is_file():
                    uri, _ = image_file(src, False)
                    idx = len(doc.setdefault('images', []))
                    doc['images'].append({'uri': uri})
                    doc.setdefault('textures', []).append({'source': idx})
                    info['normalTexture'] = {'index': idx, 'scale': .75}
                    pbr['roughnessFactor'] = .34
        elif tex and (value := mat.find('./ParamTable/' + tex).get('Value')):
            src = native(value).with_suffix('.astc')
            if native_materials and not src.exists() and 'hgmd_chaguan' in src.parts:
                src = SOURCE / 'levelsets/padifufurenchaguan/textures' / src.name
            if src.is_file():
                states = mat.find('RenderStates')
                alpha_test = states is not None and int(states.get('AlphaRef', 0)) > 0
                foliage = any(tag in path.stem for tag in ('grass', 'tree', 'zhiwu', '_shu0', 'qizhi'))
                # Opaque castle materials store emissive masks in the alpha channel.
                uri, alpha = image_file(src, alpha_test or foliage or ((unlit or native_materials) and blend) or path.stem == 'hgwz_xiyang_sun')
                idx = len(doc.setdefault('images', []))
                doc['images'].append({'uri': uri})
                doc.setdefault('textures', []).append({'source': idx})
                pbr['baseColorTexture'] = {'index': idx}
                if path.stem.startswith('hgwzhp_') and mat.find(".//ShaderMacro/*[@Key='EMISSIVE_ALPHA_ENABLE']") is not None:
                    mask = emission_mask(src)
                    if mask:
                        emissive = len(doc['images'])
                        doc['images'].append({'uri':mask})
                        doc['textures'].append({'source':emissive})
                        info['emissiveTexture'] = {'index':emissive}
                        info['emissiveFactor'] = [1,.49,.16]
                if native_materials and technique is not None and 'emission.fx' in technique.get('TechName',''):
                    color = mat.find('./ParamTable/EmissionColor')
                    intensity = mat.find('./ParamTable/EmissionIntensity')
                    if color is not None:
                        power = float(intensity.get('Value')) if intensity is not None else 1
                        info['emissiveTexture'] = {'index':idx}
                        info['emissiveFactor'] = [min(1,max(0,float(c)*power)) for c in color.get('Value').split(',')[:3]]
                if (unlit or native_materials) and blend:
                    info['alphaMode'] = 'BLEND'
                    if native_materials:
                        pbr['baseColorFactor'] = [1,1,1,int(states.get('AlphaVal','255'))/255]
                elif alpha:
                    info.update(alphaMode='MASK', alphaCutoff=.35)
        if 'grass' in path.stem:
            pbr['baseColorFactor'] = [.22, .33, .13, 1]
        material = len(doc.setdefault('materials', []))
        doc['materials'].append(info)
        indices = builder.accessor(faces[start:start + count].ravel(), 'SCALAR', '<u2' if len(pos) <= 65535 else '<u4')
        prims.append(dict(attributes=attrs, indices=indices, material=material))
        start += count
    if start != len(faces):
        raise ValueError(f'Incomplete mesh {path}')
    doc.update(meshes=[{'primitives': prims}], nodes=[{'mesh': 0}])
    doc['scenes'][0]['nodes'] = [0]
    name = key(path) + '.glb'
    save_glb(doc, builder.buf, OUT / name)
    return name


def placement(node):
    matrix = np.eye(4)
    if node.get('Rotation'):
        matrix = np.fromstring(node.get('Rotation'), sep=',').reshape(4, 4).T.copy()
    matrix[:3, :3] @= np.diag(np.fromstring(node.get('Scale', '1,1,1'), sep=','))
    matrix[:3, 3] = np.fromstring(node.get('Position', '0,0,0'), sep=',')
    return matrix


def walk_triangles(path, matrix):
    mesh = model(path.with_suffix('.mesh'))
    world = np.asarray(mesh.position) @ matrix[:3, :3].T + matrix[:3, 3]
    world[:, 0] *= -1
    tris = world[np.array(mesh.face)]
    normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    return tris[np.abs(normals[:, 1]) > .70 * np.linalg.norm(normals, axis=1)]


def export_rider():
    from player_motion_library import convert, CACHE
    from pack_player_motion import compact, OUT as PACKED
    broom = export_mesh(SOURCE / 'model/items/saoba_all/saoba_tongyong/saoba_tongyong.gim')
    for sex in ('male', 'female'):
        motions = {}
        for name in ('idle', 'walk', 'idle_saoba', 'run_saoba'):
            _, _, key, error = convert((sex, name))
            if error:
                raise ValueError((sex, name, error))
            compact(CACHE / (key + '.json'))
            motions[name] = json.loads((PACKED / (key + '.json')).read_text())
        (OUT / (sex + '-rider.json')).write_text(json.dumps(
            dict(broom=broom, motions=motions), separators=(',', ':')))


def export_sunset():
    name = 'huogewozi'
    source = SOURCE/'scene'/name/(name+'.scn')
    entities = ET.parse(source).find('Scene/Entities')
    files = {f.tag:native(f.get('Path')) for f in entities.find('AllFiles')}
    layers = []
    for node in entities.findall('Models/model'):
        path = files['File_'+node.get('FilePathIndex')]
        if path.stem in {'hgwz_xiyang_sky','hgwz_xiyang_sun'}:
            layers.append(dict(name=path.stem,file=export_mesh(path),
                               matrices=[(FLIP @ placement(node) @ FLIP).T.ravel().tolist()]))
    (OUT/'sunset.json').write_text(json.dumps(layers,separators=(',',':')))


def export_scene(name):
    source = SOURCE / 'scene' / name / (name + '.scn')
    scene = ET.parse(source).find('Scene')
    entities = scene.find('Entities')
    files = {f.tag: native(f.get('Path')) for f in entities.find('AllFiles')}
    groups = defaultdict(list)
    ground = []
    omitted = Counter()
    baked = {}
    atlas = entities.find('ModelLightmaps')
    light_dir = native(atlas.find('LightMapPath').get('Path'))
    for n in entities.find('Models').iter('model'):
        path = files['File_' + n.get('FilePathIndex')]
        matrix = placement(n)
        terrain = re.fullmatch(r'huogewozi_dixing(?:_0[1-5]|_lu)?', path.stem)
        if terrain or path.stem in {'hgwz_xunlu_caodi', 'hgwz_xunlu_shiban', 'hgwz_xunlu_muban',
                         'kuidiqi_dibiao', 'hgwzhp_xiaoqiao_dibiao', 'hgwzhp_dibiao', 'hgwzhp_dibiao_01'}:
            ground.append(walk_triangles(path, matrix))
        helper_node = re.search(r'nofly|jinfei|dianji|walkcol|^col_', n.get('Name', ''))
        shader_proxy = path.stem in {'huogewozi_light', 'huogewozi_shengwu1', 'huogewozi_shengwu2',
                                     'huogewozi_rain_big', 'huogewozi_rain_small'}
        seasonal = path.stem.startswith('hgwz_wsj_nangua')
        if seasonal or helper_node or shader_proxy or (HELPER.search(path.stem) and path.stem != 'huogewozi_sky') or n.get('Visible') == 'false' or not path.with_suffix('.mesh').exists():
            omitted[path.stem] += 1
            continue
        light = n.find('Lightmap/sub_lightmap')
        if light is not None:
            ref = atlas.find('lightmap_' + light.get('texture_index'))
            if ref is not None:
                src = (light_dir / ref.get('Path')).with_suffix('.astc')
                if src.is_file():
                    baked[path] = dict(image=image_file(src, False)[0],
                                       offset=list(map(float, light.get('uv_ofs').split(','))),
                                       scale=list(map(float, light.get('uv_scale').split(','))),
                                       gain=list(map(float, light.get('lightmap_scale', '1,1,1').split(','))))
        groups[path].append((FLIP @ matrix @ FLIP).T.round(6).ravel().tolist())
    entries = []
    for path, matrices in sorted(groups.items(), key=lambda kv: (not kv[0].stem.startswith('hgwzhp'), kv[0].stem)):
        group = dict(file=export_mesh(path), name=path.stem, matrices=matrices)
        if len(matrices) == 1 and path in baked:
            group['light'] = baked[path]
        entries.append(group)
    ground_file = name + '-ground.bin'
    np.concatenate(ground).astype('<f4').tofile(OUT / ground_file)
    manifest = dict(lighting=scene_lighting(scene,source), ground=ground_file, source=source.relative_to(SOURCE).as_posix(), groups=entries, omitted=omitted)
    (OUT / (name + '.json')).write_text(json.dumps(manifest, separators=(',', ':')))
    print(name, len(entries), 'meshes,', sum(map(len, groups.values())), 'instances', flush=True)


if __name__ == '__main__':
    export_sunset()
    export_rider()
    for scene in ['huogewozi', 'huogewozi_heiye']:
        export_scene(scene)
