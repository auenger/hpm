"""Refresh the public gallery media after importing new local card resources."""
import json,hashlib,shutil
from pathlib import Path
from public_media import ROOT, RELEASE, media, rows
out=ROOT/'site';out.mkdir(exist_ok=True);(out/'art').mkdir(exist_ok=True)
shutil.copy(ROOT/'pictures/image/d2d4a29f.webp',out/'hero.webp')
def copy(p):
    src=ROOT/p;dst=Path('art')/(hashlib.sha1(p.encode()).hexdigest()[:16]+src.suffix)
    if not (out/dst).exists():shutil.copy(src,out/dst)
    return dst.as_posix()
videos=media();cards=rows('theme/spell-cards.js')
for card in cards:
    for row in card['media']:
        p=row[2];row[2]=RELEASE+videos[p][2] if row[0]=='视频' else copy(p)
        row[3]=row[2]
public=[dict(name=n,poster=copy(poster) if poster else '',url=RELEASE+filename) for n,poster,filename in videos.values()]
(out/'catalog.js').write_text('window.spellCards='+json.dumps(cards,ensure_ascii=False,separators=(',',':'))+';window.publicVideos='+json.dumps(public,ensure_ascii=False,separators=(',',':'))+';')

