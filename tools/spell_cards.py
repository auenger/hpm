"""Group collectible cards, card skins, and local media by the game's explicit references."""
from pathlib import Path
import json,re,hashlib
from collections import defaultdict
ROOT=Path(__file__).resolve().parents[1]
def table(n):return json.loads((ROOT/'configs'/(n+'.json')).read_text())
def rows(f):return json.JSONDecoder().raw_decode((ROOT/f).read_text().split('=',1)[1])[0]
images={v[0]:v for f in ['gallery.js','updates.js'] for v in rows(f)}
gifs=defaultdict(list)
for r in rows('animated.js'):gifs[r[2]].append(r)
movies=defaultdict(list)
for r in rows('media-extra.js'):
    m=re.search(r'/(mozhou|card|kapi)_(\d+)\.mp4$',r[0])
    if m:movies[m[2]].append(r)
texts={}
for t in ['old_language_text_cn','language_text_cn','name_text_cn','item_text_cn']:
    texts.update({k:v['text_cn'] for k,v in table(t).items() if 'text_cn' in v})
def label(key):return texts.get(key,'')
skins=defaultdict(list)
for k,r in table('card_skin').items():skins[str(r['card_id'])].append((k,r))
emotions={str(v.get('trans_item')):v for v in table('spine_emotion').values()}
item_names={str(v["card_id"]):label(v.get("name")) for v in table("item").values() if v.get("card_id") and label(v.get("name"))}
cards=[];jobs={}
for key,r in sorted(table('card').items(),key=lambda item:int(item[0])):
    if not r['put_flag'] or r['card_type'] not in (1,2,3):continue
    name=label(r['name_id']) or item_names.get(key) or r.get('spell_word') or key;media=[]
    def add(kind,title,url,src):
        if url and all(row[2]!=url for row in media):media.append([kind,title,url,src])
    def picture(path,title):
        if not path:return
        row=images.get(str(Path(path).with_suffix('.astc')))
        if row:add('图片',title,row[1],row[2])
    for variant,info in [(key,r),*skins[key]]:
        prefix='' if variant==key else (label(info.get('skin_name')) or '卡牌皮肤 '+variant)+' · '
        icon=info.get('low_icon') or info.get('icon','')
        picture(icon,prefix+'卡面')
        picture(icon.replace('/skill_card_small/','/skill_card_big/'),prefix+'大卡面')
        for j,path in enumerate(info.get('detail_img_path','').split(','),1):picture(path.strip(),prefix+'故事插画 '+str(j))
        picture(info.get('book_bg'),prefix+'魔法书背景')
        for field,title in [('spine_file','动态卡面'),('book_spine_file','魔法书展示')]:
            base=info.get(field,'')
            if not base:continue
            raw='originals/'+base;src=ROOT/(raw+'.json');ap=ROOT/(raw+'.atlas')
            if not src.is_file() or not ap.is_file():continue
            digest=hashlib.sha1(base.encode()).hexdigest()[:16];out='animated/cards/'+digest+'.gif'
            atlas=ap.read_text();pages={}
            for fn in re.findall(r'(?:^|\n)([^\r\n]+\.png)\r?\nsize:',atlas):
                row=images.get(str(Path(base).parent/Path(fn).with_suffix('.astc')))
                if row:pages[fn]=row[1]
            if pages:jobs[out]=[raw,pages]
            if (ROOT/out).is_file():add('GIF',prefix+title,out,raw+'.json')
    e=emotions.get(str(r.get('proficiency_emoji')))
    if e:
        picture(e.get('pic_path'),'熟练度表情')
        for gif in gifs['originals/'+e.get('json_path','')]:add('GIF','卡牌表情 · '+Path(gif[0]).stem,gif[1],gif[2])
    for movie in movies[key]:add('视频','皮肤展示' if '/kapi_' in movie[0] else '卡牌演示',movie[1],movie[2])
    movie='films/cards/'+key+'.mp4'
    if (ROOT/movie).is_file():add('视频','卡牌教学',movie,movie)
    cards.append(dict(id=key,name=name,type={1:'咒语卡',2:'召唤卡',3:'伙伴卡'}[r['card_type']],word=r.get('spell_word',''),cost=r.get('cost'),media=media))
(ROOT/'theme/spell-cards.js').write_text('window.spellCards='+json.dumps(cards,ensure_ascii=False,separators=(',',':'))+';')
if __name__=='__main__':
    import sys
    if len(sys.argv)>1:Path(sys.argv[1]).write_text(json.dumps(jobs))
    print(len(cards),'cards,',len(jobs),'animation sources')
