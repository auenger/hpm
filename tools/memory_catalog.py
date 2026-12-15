"""Local-only: prepare static gallery previews; no Python is needed by the website."""
from pathlib import Path
import json,re,hashlib,shutil,concurrent.futures,zipfile
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];STAGE=ROOT/'release-build/memory-runtime';DATA=json.load(open('/tmp/hpm-media-index.json'))
(STAGE/'memory/posters').mkdir(parents=True,exist_ok=True);(STAGE/'memory/images').mkdir(parents=True,exist_ok=True)
rows=[];files={};images={}
aliases=[('kashandela|cassandra','卡珊德拉'),('dannier|daniel','丹尼尔'),('luobin|robyn','萝宾'),('aiwei|ivy','艾薇'),('luodi|lottie','洛蒂'),('halibote|harry','哈利'),('heming|hermione','赫敏'),('dengbuliduo|dumbledore','邓布利多'),('snape|sineipu','斯内普'),('luna','卢娜'),('yuechishou','月痴兽'),('ron','罗恩')]
names={'baoqian':'抱歉','guzhang':'鼓掌','chuishao':'吹哨','daxiao':'大笑','buxing':'不行','ketangsikao':'课堂思考','hghlcx':'乘车','ron_baolingshi':'抱零食'}
def label(path):
 stem=Path(path).stem
 if stem in ['idle','animation','play','action','loop']:stem=Path(path).parent.name
 base=names.get(stem,stem.replace('_',' '));person=next((v for k,v in aliases if re.search(k,path,re.I)),'')
 return (person+' · ' if person and person not in base else '')+base
for source,p,*_ in {r[0]:r for r in DATA['collection']+DATA['updates']}.values():
 if not re.match(r'image/(partner_icon|profile_portrait|chat_icon|head|emotion|emotion_spine|diary|loading|dance|activity_bg)/',source) or not (ROOT/p).is_file():continue
 group='舞会回忆' if '/dance/' in source else '表情与GIF' if '/emotion' in source else '剧情与任务' if '/diary/' in source else '场景插画' if any(x in source for x in ['/loading/','/activity_bg/']) else '伙伴与头像'
 uid=hashlib.sha1(source.encode()).hexdigest()[:16];dest='memory/images/'+uid+Path(p).suffix;files[dest]=ROOT/p;images[source]=dest
 rows.append(dict(id=uid,title=label(source),kind='图片',group=group,url=dest,poster=dest,source=source))
def gif(row):
 source,url,original,*_=row;uid=Path(url).stem;dest=STAGE/'memory/posters'/(uid+'.webp')
 if not dest.exists():
  with Image.open(ROOT/url) as im:
   im.seek(min(max(1,im.n_frames//3),im.n_frames-1));im=im.convert('RGBA');im.thumbnail((180,180));im.save(dest,'WEBP',quality=82)
 return dict(id='gif-'+uid,title=label(source),kind='GIF',group='表情与GIF' if any(s in source for s in ['biaoqing','emotion','emote']) else '动画与GIF',url=url,poster=str(dest.relative_to(STAGE)),source=source),url,ROOT/url
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for row,url,path in pool.map(gif,DATA['animated']):rows.append(row);files[url]=path;files[row['poster']]=STAGE/row['poster']
for video in DATA['publicVideos']:
 rows.append(dict(id=Path(video['url']).stem,title=video['name'],kind='视频',group='影片',url=video['url'],poster=video.get('poster',''),source=Path(video['url']).name))
for row in json.load(open(ROOT/'release-build/dance-audio.json')):
 row['poster']=images.get(row.pop('posterSource'),'');row.pop('tracks',None);rows.append(row);files[row['url']]=STAGE/row['url']
(ROOT/'site/memory-catalog.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
packs={};part=1;size=0;archive=None
for name,path in sorted(files.items()):
 if archive is None or size+path.stat().st_size>220*1024**2:
  if archive:archive.close();packs[file.name]=hashlib.sha256(file.read_bytes()).hexdigest()
  file=ROOT/'release-build/runtime'/f'memories-20261123-{part:02}.zip';part+=1;archive=zipfile.ZipFile(file,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=1);size=0
 archive.write(path,name);size+=path.stat().st_size
if archive:archive.close();packs[file.name]=hashlib.sha256(file.read_bytes()).hexdigest()
(ROOT/'scripts/media-assets.json').write_text(json.dumps(packs,indent=2)+'\n')
print('Preview entries',len(rows),'static files',len(files),'packs',list(packs))
