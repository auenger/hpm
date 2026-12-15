"""Rebuild individual UI sprites and echo effect previews from Cocos atlas metadata."""
import hashlib
import json
import plistlib
import re
import struct
from collections import defaultdict
from pathlib import Path

import texture2ddecoder
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / "originals/ui"
blocks = [(4,4),(5,4),(5,5),(6,5),(6,6),(8,5),(8,6),(8,8),(10,5),(10,6),(10,8),(10,10),(12,10),(12,12)]
items, effects, skipped = [], [], []
sequences = defaultdict(dict)
for plist in sorted(source.rglob("*.plist")):
    try:
        atlas = plistlib.loads(plist.read_bytes())
    except (ValueError, plistlib.InvalidFileException):
        continue
    if not atlas.get("frames"):
        continue
    actual = atlas.get("metadata",{}).get("textureFileName",plist.with_suffix(".png").name)
    texture = next((t for t in (plist.with_suffix(".astc"),plist.with_name(Path(actual).name),plist.with_suffix(".png")) if t.exists()),None)
    if not texture:
        skipped.append(str(plist.relative_to(root)))
        continue
    data = texture.read_bytes()
    if data.startswith(b"\x89PNG"):
        with Image.open(texture) as png:
            im=png.convert("RGBA")
    elif data.startswith(b"\xabKTX 11"):
        fmt, _, width, height = struct.unpack_from("<4I",data,28)
        pos = 68 + struct.unpack_from("<I",data,60)[0]
        bx, by = blocks[fmt - (0x93d0 if fmt >= 0x93d0 else 0x93b0)]
        im = Image.frombytes("RGBA",(width,height),texture2ddecoder.decode_astc(data[pos:],width,height,bx,by),"raw","BGRA")
    else:
        skipped.append(str(plist.relative_to(root)))
        continue
    atlas_path = str(texture.relative_to(root))
    folder_id = hashlib.sha1(atlas_path.encode()).hexdigest()[:14]
    dest = root/"sprites"/folder_id
    dest.mkdir(parents=True,exist_ok=True)
    for idx,(name, props) in enumerate(atlas["frames"].items()):
        def nums(key): return [int(x) for x in re.findall(r"-?\d+",props[key])]
        modern = "textureRect" in props
        x,y,w,h = nums("textureRect" if modern else "frame")
        rotated = props.get("textureRotated" if modern else "rotated",False)
        region = im.crop((x,y,x+(h if rotated else w),y+(w if rotated else h)))
        if rotated:
            region = region.transpose(Image.Transpose.ROTATE_90)
        sw,sh = nums("spriteSourceSize" if modern else "sourceSize")
        if modern:
            ox,oy=nums("spriteOffset")
            left,top=round((sw-w)/2+ox),round((sh-h)/2-oy)
        else:
            left,top,*_=nums("sourceColorRect")
        frame = Image.new("RGBA",(sw,sh))
        frame.paste(region,(left,top))
        target = dest/f"{idx}.webp"
        if not target.exists() or target.stat().st_mtime < max(texture.stat().st_mtime,plist.stat().st_mtime):
            frame.save(target,"WEBP",quality=90,method=0)
        path = "ui/"+name
        items.append([path,str(target.relative_to(root)),atlas_path,sw,sh])
        m = re.match(r"(.+?)_?(\d+)\.png$",path)
        if m and path.startswith("ui/echo_head/resource/vx/"):
            sequences[m[1]][int(m[2])] = (target,atlas_path)
for key, numbered in sequences.items():
    ids = sorted(numbered)
    if len(ids) < 5 or ids != list(range(ids[0],ids[-1]+1)): continue
    frames=[]
    for i in ids:
        with Image.open(numbered[i][0]) as im:
            frames.append(im.convert("RGBA"))
    if len({im.size for im in frames})!=1:continue
    dest = root/"films"/("echo-"+hashlib.sha1(key.encode()).hexdigest()[:12]+".gif")
    frames[0].save(dest,save_all=True,append_images=frames[1:],duration=70,loop=0,disposal=2)
    effects.append([key+" · 回响特效序列.gif",str(dest.relative_to(root)),numbered[ids[0]][1],*frames[0].size])
(root/"sprites.js").write_text("window.sprites="+json.dumps(items,ensure_ascii=False)+";window.effects="+json.dumps(effects,ensure_ascii=False)+";")
print(len(items),len(effects),"missing atlas textures",len(skipped))
(root/"atlas-unavailable.json").write_text(json.dumps(skipped))
