"""Archive current finalized background packs in batches, preserving each game resource root."""
import hashlib
import json
import re
import struct
import subprocess
import sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
docs=Path.home()/'Library/Containers/com.netease.harrypotter/Data/Documents'
plan=dict(re.findall(r"need_download: \(u'(res_silent[^']+)', (\d+),",(docs/'log.txt').read_text(errors='ignore')))
for live in sorted(d for d in docs.glob('res_silent*') if d.is_dir()):
    batch=[]
    for p in sorted(live.rglob('*')):
        if not p.is_file():continue
        name=str(p.relative_to(docs));rel=p.relative_to(live)
        if name not in plan or p.stat().st_size!=int(plan[name]):continue
        if p.suffix!='.npk':
            out=root/'downloads/loose'/name
            if not out.exists():
                out.parent.mkdir(parents=True,exist_ok=True);subprocess.run(['cp','-c',p,out],check=True)
            continue
        single=root/'downloads'/('background-'+name.replace('/','-')[:-4])
        if (single/'gallery.js').exists():continue
        if any((d/'res'/rel).exists() and (d/'gallery.js').exists() for d in (root/'downloads').glob('background-group-'+live.name+'-*')):continue
        with p.open('rb') as f:
            m,n,_,_,_,o=struct.unpack('<4s5I',f.read(24))
        if m!=b'NXPK' or o+28*n!=p.stat().st_size:continue
        batch.append(p)
    if not batch:continue
    label=live.name+'-'+hashlib.sha1('\n'.join(str(f) for f in batch).encode()).hexdigest()[:7]
    folder=root/'downloads'/('background-group-'+label)
    (folder/'res').mkdir(exist_ok=True,parents=True)
    subprocess.run(['cp','-c',docs/'res/resdb',folder/'res/resdb'],check=True)
    for p in batch:
        out=folder/'res'/p.relative_to(live);out.parent.mkdir(exist_ok=True,parents=True)
        subprocess.run(['cp','-c',p,out],check=True)
    subprocess.run([sys.executable,root/'tools/extract.py','--layer',str(folder.relative_to(root))],check=True)
    print(live.name,len(batch),flush=True)
