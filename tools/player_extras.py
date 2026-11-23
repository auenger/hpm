"""Include player-linked FX geometry, UI artwork, and associated lossless images."""
from concurrent.futures import ProcessPoolExecutor
import json,re
import editable
from pathlib import Path
source=editable.SOURCE
terms=re.compile(r'(^|/)(?:character|huoban|mozhang|wand|pet|maotouying|shenqidongwu|clothes|cloth|clothing|face|makeup|hair|hat|accessory|earring|glasses|scarf|broom|saoba|player|partner|profile_portrait|item_icon|head|skin)(?:[/_.]|$)')
if __name__=='__main__':
    paths=[]
    for folder in ['fx','image','ui','model/other','model/texture']:
        for p in (source/folder).rglob('*'):
            if p.suffix not in ('.astc','.mesh','.skeleton'):continue
            rel=str(p.relative_to(source))
            if folder in ('image','model/other','model/texture') or terms.search(rel):paths.append(p)
    errors=[]
    with ProcessPoolExecutor(4) as pool:
        for res in pool.map(editable.export,paths,chunksize=24):
            if res:errors.append(res)
    (editable.DEST/'extra-unconverted.json').write_text(json.dumps(errors))
    print('extra sources',len(paths),'failures',len(errors))
