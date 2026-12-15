"""Generate the public download list from the finished release volumes."""
import json,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
packs=[]
for p in sorted((root/'release-build/packs').glob('*.zip')):
    with zipfile.ZipFile(p) as z:
        files=z.namelist()
        packs.append([p.name,len(files),p.stat().st_size,files[0],files[-1]])
(root/'site/volumes.js').write_text('window.volumes='+json.dumps(packs,ensure_ascii=False,separators=(',',':'))+';')
