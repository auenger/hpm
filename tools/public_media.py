"""Create a public video index and stage uniquely named MP4s for GitHub Releases."""
import hashlib,json,os,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
RELEASE='https://github.com/auenger/hpm/releases/download/memorial-assets/'
def rows(f):return json.JSONDecoder().raw_decode((ROOT/f).read_text().split('=',1)[1])[0]
def media():
    result={}
    for f in ['films.js','media-extra.js']:
        for r in rows(f):
            if r[1].endswith('.mp4'):result[r[1]]=(Path(r[0]).stem,r[5] if len(r)>5 else '')
    cards=rows('theme/spell-cards.js')
    for card in cards:
        for kind,title,url,src in card['media']:
            if kind=='视频':result[url]=(card['name']+' · '+title,result.get(url,('',''))[1])
    return {p:(name,poster,'video-'+hashlib.sha1(p.encode()).hexdigest()[:8]+'-'+re.sub('[^a-zA-Z0-9_-]','_',Path(p).stem)+'.mp4') for p,(name,poster) in result.items()}
if __name__=='__main__':
    dest=ROOT/'release-build/videos';dest.mkdir(parents=True,exist_ok=True)
    for p,(_,_,name) in media().items():
        if not (dest/name).exists():os.link(ROOT/p,dest/name)
