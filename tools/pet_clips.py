"""Export the matching local pet idle clips against the original skeleton names."""
from editable import ROOT,SOURCE,DEST
from core.npk.neox_anim import Animation,Skeleton,Clip
from pathlib import Path
import json,re,base64,hashlib
import numpy as np
items=json.loads((ROOT/'wear-catalog.js').read_text().split('=',1)[1].split(';window.wearSockets')[0])
items+=json.loads((DEST/"beasts.json").read_text())
index={};variants={}
for item in items:
    if item['s'] not in (103,104) or not item['m'] or item['m'] in index:continue
    gim=SOURCE/item['g'];folder=gim.parent
    text=gim.read_text(errors='replace')
    configs=re.findall(r'<FileName\s+Value="([^"]+\.animconfig)"',text,flags=re.I)
    folders=[folder]
    if configs:
        ref=(folder/configs[0].replace(chr(92),'/')).resolve()
        folders.insert(0,ref.parent)
    dirs=[d for f in folders for d in f.glob('animations_*') if d.is_dir()]
    dirs.sort(key=lambda d:(not d.name.startswith('animations_'+gim.stem),len(d.name)))
    names=[item.get('anim'), 'idle','idle_sushe','idle01','idle_01','general_idle01','idle_tiao','idle_doze','idle_zhangwang','idle_flapping','idle_look','general_idle02','sushe_idle02','fly01','fly_idle']
    clips=[]
    for name in dict.fromkeys(filter(None,names)):
        p=next((d/(name+'.rawanimation') for d in dirs if (d/(name+'.rawanimation')).is_file()),None)
        if not p:continue
        a=Animation(p.read_bytes());sk=Skeleton((p.parent/a.skeleton_path.replace(chr(92),'/')).read_bytes());clip=Clip(name,a,sk)
        packed=[]
        for key,v in [('position',clip.positions),('quaternion',clip.rotations),('scale',clip.scales)]:
            v=v.copy()
            if key=='position':v[:,:,0]*=-1
            if key=='quaternion':v[:,:,1:3]*=-1
            for i,name in enumerate(clip.bone_names):
                vals=v[:,i];constant=np.max(np.abs(vals-vals[0]))<1e-5
                buf=(vals[:1] if constant else vals).astype('<f4').tobytes()
                packed.append([name.lower().replace(' ','_'),key,base64.b64encode(buf).decode()])
        key='a'+hashlib.sha1(str(p).encode()).hexdigest()[:16]
        payload=[clip.frame_count,clip.frame_rate,packed]
        (ROOT/'editable/wear'/(key+'.js')).write_text('window.wearResource('+json.dumps(key)+','+json.dumps(payload,separators=(',',':'))+');');clips.append(key)
    if clips:index[item['m']]=clips[0];variants[item['m']]=clips
(ROOT/'theme/pet-clips.js').write_text('window.petClips='+json.dumps(index)+';window.petVariants='+json.dumps(variants)+';')
print(len(index))
