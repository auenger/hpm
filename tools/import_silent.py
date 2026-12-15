"""Archive finalized resource packs named in the game's active background download plan."""
import re
import struct
import subprocess
import sys
import time
from pathlib import Path

root=Path(__file__).resolve().parents[1]
docs=Path.home()/'Library/Containers/com.netease.harrypotter/Data/Documents'
while True:
    log=(docs/'log.txt').read_text(errors='ignore')
    planned=dict(re.findall(r"need_download: \(u'(res_silent[\w/]*/[\w/]+\.npk)', (\d+),",log))
    if not planned: raise RuntimeError("No background download plan found")
    waiting=[]
    for file, expected in planned.items():
        origin=docs/file
        mount=Path(*Path(file).parts[1:])
        dest=root/'downloads'/('background-'+file.replace('/','-').removesuffix('.npk'))
        if (dest/'gallery.js').is_file():continue
        if not origin.exists():
            candidates=sorted(origin.parent.glob(origin.name+".silent_tmp*")) if origin.parent.exists() else []
            if len(candidates)==1 and time.time()-candidates[0].stat().st_mtime>20:
                origin=candidates[0]
        if not origin.exists() or origin.stat().st_size!=int(expected):
            waiting.append(file);continue
        with origin.open('rb') as h:
            magic,count,_,_,_,start=struct.unpack('<4s5I',h.read(24))
        if magic!=b'NXPK' or start+count*28!=int(expected):
            waiting.append(file);continue
        archived=dest/'res'/mount
        archived.parent.mkdir(exist_ok=True,parents=True)
        subprocess.run(['cp','-c',origin,archived],check=True)
        subprocess.run(['cp','-c',docs/'res/resdb',dest/'res/resdb'],check=True)
        subprocess.run([sys.executable,root/'tools/extract.py','--layer',str(dest.relative_to(root))],check=True)
    if not waiting:break
    print('Pending',waiting,flush=True)
    time.sleep(10)
