"""Convert archived SCN layouts, walk meshes and their native baked lighting."""
import importlib
import json
import re
from collections import Counter, defaultdict

assets = importlib.import_module('prepare-castle')
from editable import FLIP, ROOT, SOURCE
import numpy as np

OUT = ROOT / 'release-build/native-locations'
OUT.mkdir(exist_ok=True)
assets.OUT = OUT
helpers = re.compile(r'(?:^|_)(?:col\d*|xunlu|block\d*|baoweihe|light|smoke|cloud\d*|zhezhao|yun)(?:_|$)')


def convert(place):
    source = SOURCE / 'scene' / (place['source'] + '.scn')
    scene = assets.ET.parse(source).find('Scene')
    entities = scene.find('Entities')
    files = {f.tag: assets.native(f.get('Path')) for f in entities.find('AllFiles')}
    atlas = entities.find('ModelLightmaps')
    groups, ground, omitted = defaultdict(list), [], Counter()
    for node in entities.findall('Models/model'):
        path = files['File_' + node.get('FilePathIndex')]
        if not path.is_file() and path.parent.name == 'hgmd_chaguan':
            alternate = SOURCE / 'levelsets/padifufurenchaguan' / path.name
            if alternate.is_file():
                path = alternate
        matrix = assets.placement(node)
        if re.fullmatch(place['floor'], path.stem):
            ground.append(assets.walk_triangles(path, matrix))
        if node.get('Visible') == 'false' or helpers.search(path.stem) or not path.with_suffix('.mesh').is_file():
            omitted[path.stem] += 1
            continue
        light = node.find('Lightmap/sub_lightmap')
        baked = None
        if atlas is not None and light is not None:
            ref = atlas.find('lightmap_' + light.get('texture_index'))
            if ref is not None:
                image = (assets.native(atlas.find('LightMapPath').get('Path')) / ref.get('Path')).with_suffix('.astc')
                if image.exists():
                    baked = (assets.image_file(image, False)[0], light.get('uv_ofs'), light.get('uv_scale'), light.get('lightmap_scale','1,1,1'))
        groups[(path,baked)].append((FLIP @ matrix @ FLIP).T.round(6).ravel().tolist())
    entries = []
    for (path, baked), matrices in groups.items():
        group = dict(name=path.stem, file=assets.export_mesh(path,native_materials=True), matrices=matrices)
        if baked:
            group['light'] = dict(image=baked[0], **{k:list(map(float,v.split(','))) for k,v in zip(('offset','scale','gain'),baked[1:])})
        entries.append(group)
    floor = np.concatenate(ground)
    floor.astype('<f4').tofile(OUT / (place['id'] + '.bin'))
    cameras = []
    for camera in scene.findall('PresetCameras/Camera'):
        m = np.fromstring(camera.get('Transform'), sep=',').reshape(4,4)
        eye, direction = m[3,:3].copy(), m[2,:3].copy()
        eye[0] *= -1
        direction[0] *= -1
        cameras.append(dict(eye=eye.tolist(), target=(eye+direction*65).tolist()))
    if place.get('arrivalView'):
        cameras.insert(0,place['arrivalView'])
    centers = floor.mean(axis=1)
    # Pick an actual walk triangle close to the authored street-level view.
    eye = np.array(place.get('entry', cameras[0]['target'] if cameras else np.median(centers,axis=0)))
    spawn = centers[np.argmin(np.linalg.norm(centers-eye,axis=1))]
    if not cameras:
        cameras.append(dict(eye=(spawn+[0,27,-50]).tolist(),target=(spawn+[0,12,0]).tolist()))
    report = dict(groups=entries, ground=place['id']+'.bin', spawn=spawn.tolist(), views=cameras,
                  source=str(source.relative_to(SOURCE)), omitted=omitted, lighting=assets.scene_lighting(scene,source))
    (OUT/(place['id']+'.json')).write_text(json.dumps(report,separators=(',',':')))
    print(place['id'],sum(map(len,groups.values())),'visible nodes, spawn',spawn.round(1),flush=True)


if __name__ == '__main__':
    for place in json.loads((ROOT/'local/native-locations.json').read_text()):
        convert(place)
