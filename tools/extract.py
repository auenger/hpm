"""Build the offline archive from the copied game resources.
Dependencies: lz4, mmh3, Pillow, texture2ddecoder.
"""
import argparse
import csv
import json
import struct
import zlib
from collections import defaultdict
from pathlib import Path

import lz4.block
import mmh3
import texture2ddecoder
from PIL import Image

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--layer", default="archive")
parser.add_argument("--snapshot", action="store_true", help="Only add missing originals from new versioned packs")
args = parser.parse_args()
archive = root / args.layer
base = args.layer == "archive"
output = root if base else archive
preview_prefix = "pictures" if base else args.layer+"/pictures"
paths = zlib.decompress((archive / "res/resdb").read_bytes()[16:]).decode("utf8").splitlines()
paths = sorted({line.partition(" ")[2].lower().replace(chr(92), "/") for line in paths})
blocks = [(4,4),(5,4),(5,5),(6,5),(6,6),(8,5),(8,6),(8,8),(10,5),(10,6),(10,8),(10,10),(12,10),(12,12)]
protected = set()
if args.layer.startswith("downloads/background-"):
    with (root/"downloads/initial/inventory.tsv").open() as previous:
        protected = {row["extracted_file"] for row in csv.DictReader(previous,delimiter="\t")}
gallery = []
failures = []
if args.snapshot and (base or not (archive/'snapshot.json').exists()):
    parser.error('Pass a snapshot directory as --layer')
added = output / "added.tsv"
previous_targets = {}
if args.snapshot and added.exists():
    with added.open() as prior:
        previous_targets = {(r["archive"],r["manifest_path"]):r["extracted_file"] for r in csv.DictReader(prior,delimiter="\t") if r["extracted_file"]}
index = (output / ("added.tmp" if args.snapshot else "inventory.tsv")).open("w", newline="")
writer = csv.writer(index, delimiter="\t")
if not index.tell(): writer.writerow(["archive", "signature", "offset", "stored_bytes", "original_bytes", "manifest_path", "extracted_file"])
snapshot = json.loads((archive/'snapshot.json').read_text())['files'] if args.snapshot else None
packs = [archive/n for n,e in snapshot.items() if n.endswith('.npk') and not e['known']] if snapshot is not None else archive.rglob("*.npk")
for pack in sorted(packs):
    mount = pack.relative_to(archive / "res").with_suffix("").as_posix() + "/" if pack.is_relative_to(archive / "res") else ""
    if args.snapshot and pack.parent != archive:
        pieces = pack.relative_to(archive).with_suffix('').parts[1:]
        mount = '/'.join(pieces) + '/'
    names = defaultdict(list)
    if not pack.name.startswith("script"):
        for path in paths:
            if path.startswith(mount):
                relative = path[len(mount):].replace("/", chr(92))
                names[mmh3.hash(relative, 0x9747b28c, signed=False)].append(path)
    with pack.open("rb") as stream:
        magic, count, _, _, _, start = struct.unpack("<4s5I", stream.read(24))
        stream.seek(start)
        records = list(struct.iter_unpack("<7I", stream.read()))
        assert magic == b"NXPK" and len(records) == count
        for sig, offset, size, original, _, _, flag in records:
            candidates = names.get(sig, [])
            name = candidates[0] if len(candidates) == 1 else ""
            target = ""
            if not pack.name.startswith("script"):
                if args.snapshot and (not name or (root/'originals'/name).exists()):
                    pack_key = str(pack.relative_to(root))
                    writer.writerow([pack_key,hex(sig),offset,size,original," | ".join(candidates),previous_targets.get((pack_key,name),"")])
                    continue
                name_or_id = name or f"_unresolved/{pack.stem}/{sig:08x}-{offset}.bin"
                assert not name_or_id.startswith("/") and ".." not in Path(name_or_id).parts
                target = "originals/" + name_or_id
                if target in protected:
                    target = args.layer + "/" + target
                out = root / target
                out.parent.mkdir(exist_ok=True, parents=True)
                stream.seek(offset)
                data = stream.read(size)
                assert flag >> 16 in (0,1)
                if flag >> 16:
                    data = bytes(v ^ ((6+i)&255) for i,v in enumerate(data[:128])) + data[128:]
                if flag & 65535 == 2:
                    data = lz4.block.decompress(data, uncompressed_size=original)
                elif flag & 65535 == 1:
                    data = zlib.decompress(data)
                else:
                    assert flag & 65535 == 0
                assert len(data) == original
                if args.snapshot:
                    with out.open('xb') as new_file:
                        new_file.write(data)
                    writer.writerow([str(pack.relative_to(root)),hex(sig),offset,size,original,name,target])
                    continue
                out.write_bytes(data)
                if data.startswith(b"\xabKTX 11\xbb") and len(data)>=68:
                    try:
                        fmt, _, w, h = struct.unpack_from("<4I", data, 28)

                        pos = 64 + struct.unpack_from("<I",data,60)[0]
                        n = struct.unpack_from("<I",data,pos)[0]
                        if fmt == 0x8D64:
                            rgba = texture2ddecoder.decode_etc1(data[pos+4:pos+4+n],w,h)
                        else:
                            bx, by = blocks[fmt - (0x93d0 if fmt >= 0x93d0 else 0x93b0)]
                            assert n >= ((w+bx-1)//bx)*((h+by-1)//by)*16
                            rgba = texture2ddecoder.decode_astc(data[pos+4:pos+4+n],w,h,bx,by)
                        im = Image.frombytes("RGBA",(w,h),rgba,"raw","BGRA")
                        preview = preview_prefix+"/" + pack.stem + "/" + f"{sig:08x}.webp"
                        (root/preview).parent.mkdir(exist_ok=True,parents=True)
                        im.save(root/preview,"WEBP",quality=88,method=0)
                        gallery.append([name_or_id,preview,target,w,h])
                    except Exception as exc:
                        failures.append([name_or_id,str(exc)])
                elif data.startswith((b"GIF87a",b"GIF89a",b"\x89PNG",b"\xff\xd8\xff")):
                    gallery.append([name_or_id,target,target,0,0])
            writer.writerow([str(pack.relative_to(root)),hex(sig),offset,size,original," | ".join(candidates),target])
    print(pack.name, len(records), len(gallery),len(failures),flush=True)
if args.snapshot:
    index.close()
    (output/"added.tmp").replace(added)
    # Keep the original layers intact and replace only this snapshot's inventory rows.
    inventory = root/'inventory.tsv'
    prefix = archive.relative_to(root).as_posix()+'/'
    temp = root/'downloads'/'.inventory.tmp'
    with inventory.open(newline='') as before, temp.open('w',newline='') as after:
        for line in before:
            if not line.startswith(prefix):
                after.write(line)
        with added.open(newline='') as additions:
            next(additions)
            for line in additions:
                after.write(line)
    temp.replace(inventory)
    with added.open() as f:
        imported = {r['manifest_path'] for r in csv.DictReader(f,delimiter='\t') if r['extracted_file']}
    missing = root/'manifest-only.txt'
    pending = set(missing.read_text().splitlines()) - imported
    temp = output/'.pending.tmp'
    temp.write_text(''.join(p+'\n' for p in sorted(pending)))
    temp.replace(missing)
    print('Snapshot originals',len(imported),'remaining old references',len(pending))
    raise SystemExit
(output/"gallery.js").write_text("window.collection="+json.dumps(gallery,ensure_ascii=False)+";")
index.close()
(output/"preview-errors.json").write_text(json.dumps(failures,ensure_ascii=False))
