import json
from pathlib import Path
import hashlib,subprocess
root=Path(__file__).resolve().parents[1];rows=[]
for base in [root/'downloads/loose',root/'downloads/initial/res/movie']:
    for p in sorted(base.rglob('*.mp4')):
        name=p.relative_to(base).as_posix()
        poster=root/'films'/(hashlib.sha1(str(p.relative_to(root)).encode()).hexdigest()[:16]+'.jpg')
        if not poster.exists():
            subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(p),'-vf','thumbnail=12,scale=420:-2','-frames:v','1',str(poster)],check=True)
        local=str(p.relative_to(root));rows.append([name,local,local,0,0,str(poster.relative_to(root))])
(root/'media-extra.js').write_text('window.extraFilms='+json.dumps(rows)+';')
print(len(rows))
