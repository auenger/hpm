"""Local-only: render native Wwise dance music events to browser-playable MP3."""
from pathlib import Path
import json,subprocess,concurrent.futures,re
ROOT=Path(__file__).resolve().parents[1]
STAGE=ROOT/'release-build/memory-runtime';(STAGE/'memory/audio').mkdir(parents=True,exist_ok=True)
labels={}
for f in ['language_text_old_cn','old_language_text_cn','language_text_cn','name_text_cn']:
 for k,v in json.load(open(ROOT/'configs'/f'{f}.json')).items():labels[k]=v.get('text_cn',k) if isinstance(v,dict) else v
D=json.load(open(ROOT/'configs/dance_games.json'));styles=json.load(open(ROOT/'configs/dance_music_styles.json'))
events={}
for r in D.values():events.setdefault(r['dance_music_event'],r)
def convert(pair):
 event,r=pair;p=Path('/tmp/hpm-dance-txtp')/(event+'.txtp');dest=STAGE/'memory/audio'/(event+'.mp3');wav=Path('/tmp')/(event+'.wav')
 if not dest.exists():
  subprocess.run(['/opt/homebrew/bin/vgmstream-cli','-i','-o',str(wav),str(p)],check=True,stdout=subprocess.DEVNULL)
  try:subprocess.run(['/opt/homebrew/bin/ffmpeg','-nostdin','-v','error','-y','-i',str(wav),'-codec:a','libmp3lame','-q:a','3','-ac','2',str(dest)],check=True)
  finally:wav.unlink(missing_ok=True)
 duration=float(subprocess.check_output(['/opt/homebrew/bin/ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(dest)]))
 s=styles.get(str(r.get('dance_music_styles')),{}).get('dance_music_style_name','')
 return dict(id='dance-'+event,title=labels.get(r['music_name'],r['music_name']),kind='音乐',group='舞会回忆',url=str(dest.relative_to(STAGE)),posterSource=r['music_pic'].replace('.png','.astc'),source='wwise/music.bnk · '+event,duration=round(duration,2),tags=[labels.get(s,s)],tracks=re.findall(r'/wwise/(\d+\.wem)',p.read_text()))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(convert,events.items()))
(ROOT/'release-build/dance-audio.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
print('Ready:',len(rows),'dance recordings;',round(sum(r['duration'] for r in rows)/60,1),'minutes')
