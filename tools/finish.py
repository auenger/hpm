"""Merge local archive layers, generate integrity hashes and audit manifest coverage."""
import csv
import hashlib
import json
import struct
import zlib
from pathlib import Path

import texture2ddecoder
from PIL import Image

root=Path(__file__).resolve().parents[1]
layers=sorted((root/'downloads').glob('background-*'))+[root/'downloads/initial']
layers=[p for p in layers if (p/'gallery.js').exists()]
base=root/'base-inventory.tsv'
if not base.exists():base.write_bytes((root/'inventory.tsv').read_bytes())
with (root/'inventory.tsv').open('w') as out:
    out.write(base.read_text())
    for p in layers:
        with (p/'inventory.tsv').open() as file:
            next(file)
            for line in file:out.write(line)
rows=list(csv.DictReader((root/'inventory.tsv').open(),delimiter='\t'))
present={r['extracted_file'][10:] for r in rows if r['extracted_file'].startswith('originals/')}
latest=layers[-1]/'res/resdb'
manifest={line.partition(' ')[2].lower().replace(chr(92),'/') for line in zlib.decompress(latest.read_bytes()[16:]).decode().splitlines()}
loose={str(p.relative_to(root/'archive/res')) for p in (root/'archive/res').rglob('*') if p.is_file() and p.suffix!='.npk'}
for f in (root/'downloads/loose').rglob('*'):
    if f.is_file():loose.add(str(Path(*f.relative_to(root/'downloads/loose').parts[1:])))
with (root/'manifest-only.txt').open('w') as f:
    for path in sorted(manifest-present-loose): f.write(path+'\n')
extra={}
for name,err in json.loads((root/'preview-errors.json').read_text()):
    source=root/'originals'/name
    data=source.read_bytes();fmt,_,w,h=struct.unpack_from('<4I',data,28)
    if fmt!=0x8d64:continue
    pos=68+struct.unpack_from('<I',data,60)[0]
    im=Image.frombytes('RGBA',(w,h),texture2ddecoder.decode_etc1(data[pos:],w,h),'raw','BGRA')
    target='pictures/shader/'+hashlib.sha1(name.encode()).hexdigest()[:16]+'.webp'
    im.save(root/target,'WEBP',quality=88)
    extra[name]=[name,target,'originals/'+name,w,h]
for p in layers:
    for row in json.loads((p/'gallery.js').read_text().removeprefix('window.collection=').removesuffix(';')):
        extra[row[0]]=row
(root/'updates.js').write_text('window.updates='+json.dumps(list(extra.values()),ensure_ascii=False)+';')
with (root/'archive-sha256.tsv').open('w') as f:
    f.write('sha256\tbytes\tpath\n')
    for folder in [root/'archive',*layers]:
        for p in sorted(folder.rglob('*.npk')):
            with p.open('rb') as raw:digest=hashlib.file_digest(raw,'sha256').hexdigest()
            f.write(f'{digest}\t{p.stat().st_size}\t{p.relative_to(root)}\n')
print('entries',len(rows),'unique extracted main paths',len(present),'manifest',len(manifest),'manifest-only',len(manifest-present-loose),'packs',sum(1 for _ in (root/'archive-sha256.tsv').open())-1)
