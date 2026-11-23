"""Map wardrobe preview identifiers to ordinary GLBs and full-size PNGs for the web server."""
from pathlib import Path
import json,hashlib
root=Path(__file__).resolve().parents[1];models={}
for kind,folder,ext in [('m','models','glb'),('t','textures','png')]:
    for path in (root/'editable'/folder).rglob('*.'+ext):
        key=kind+hashlib.sha1(str(path).encode()).hexdigest()[:16]
        if (root/'editable/wear'/(key+'.js')).exists():models[key]=path.relative_to(root).as_posix()
(root/'theme/wear-http.js').write_text('window.wearURLs='+json.dumps(models,separators=(',',':'))+';')
