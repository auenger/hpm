"""Export the small, self-contained native asset set used by the duel prototype."""
from pathlib import Path
import json, re, hashlib, io, shutil, xml.etree.ElementTree as ET
import numpy as np
from PIL import Image
from editable import ROOT, SOURCE, Document, model, texture, save_glb
from player_motion_library import convert, CACHE
from pack_player_motion import compact, OUT as PACKED

OUT=ROOT/'site/duel'
OUT.mkdir(exist_ok=True)
def table(n): return json.loads((ROOT/'configs'/(n+'.json')).read_text())
def normalized(p): return p.replace('\\','/').lower()
def xml(p): return ET.fromstring(p.read_bytes().decode('gb18030','replace').lstrip('\ufeff'))
def value(s):
    try: return [float(v) for v in s.split(',')] if ',' in s else float(s)
    except (ValueError, AttributeError): return s
def frames(n): return [[float(f.get('Time','0')),value(f.get('Value','0'))] for f in n.findall('Frame')] if n is not None else []

textures={}; meshes={}; missing=[]
def export_texture(raw):
    if not raw: return None
    raw=normalized(raw)
    if raw in textures: return textures[raw]
    p=SOURCE/raw; rects=[]
    if p.suffix=='.spr':
        if not p.exists(): missing.append(raw);return None
        rows=[line.split() for line in p.read_text().splitlines() if re.search(r'\.(png|tga|dds)',line,re.I)]
        if not rows: return None
        ref=normalized(rows[0][0])
        candidates=[SOURCE/ref,p.parent/ref,p.parent/Path(ref).name]
        p=next((candidate for candidate in candidates if candidate.with_suffix('.astc').exists()),candidates[0])
        rects=[list(map(float,row[1:5])) for row in rows]
    p=p.with_suffix('.astc')
    if not p.exists(): missing.append(str(p.relative_to(SOURCE)));return None
    image=Image.open(texture(p));w,h=image.size
    key='texture-'+hashlib.sha1(raw.encode()).hexdigest()[:12]+'.webp'
    image.thumbnail((1024,1024));image.save(OUT/key,'WEBP',lossless=True)
    textures[raw]={'url':'duel/'+key,'frames':[[x/w,1-y2/h,(x2-x)/w,(y2-y)/h] for x,y,x2,y2 in rects]}
    return textures[raw]

def export_mesh(raw):
    raw=normalized(raw)
    if raw in meshes:return meshes[raw]
    p=(SOURCE/raw).with_suffix('.mesh')
    if not p.exists():missing.append(raw);return None
    m=model(p);d=Document();points=np.asarray(m.position,dtype=float);points[:,0]*=-1
    attrs={'POSITION':d.accessor(points,'VEC3',bounds=True)}
    if len(m.uv)==len(points):attrs['TEXCOORD_0']=d.accessor(m.uv,'VEC2')
    if len(m.normal)==len(points):
        ns=np.asarray(m.normal,dtype=float);ns[:,0]*=-1;attrs['NORMAL']=d.accessor(ns,'VEC3')
    d.doc['meshes']=[{'primitives':[{'attributes':attrs,'indices':d.accessor(np.asarray(m.face)[:,[0,2,1]].reshape(-1),'SCALAR','<u4')}]}]
    d.doc['nodes']=[{'mesh':0}];d.doc['scenes'][0]['nodes']=[0]
    key='mesh-'+hashlib.sha1(raw.encode()).hexdigest()[:12]+'.glb';save_glb(d.doc,d.buf,OUT/key)
    meshes[raw]='duel/'+key;return meshes[raw]

def export_fx(raw):
    root=xml(SOURCE/raw);layers=[]
    def visit(n,parents):
        if n.get('FxIgnore','').upper()=='TRUE':return
        local=value(n.get('PosOffset','0,0,0'));pos=[parents[i]+local[i] for i in range(3)]
        if n.tag in ('Model','Sprite','ParticleSystem','PolyTube'):
            tracks={};params={};mesh=None;tex=None
            if n.tag=='Model':
                g=normalized(n.get('ModelName',''));mesh=export_mesh(g)
                if not mesh:return
                p=(SOURCE/g).with_suffix('.mtg')
                if p.exists():params={x.tag:value(x.get('Value','')) for x in xml(p).findall('.//Material/ParamTable/*')}
            for u in n.findall('./ShaderComponent/Uniforms/Variables/Semantic'):
                name=u.get('Name');v=u.get('Value','');track=frames(n.find('./ShaderComponent/Uniforms/'+v))
                if track:tracks[name]=track
                elif 'KeyFrame' not in u.get('Type',''):params[name]=value(v)
            tex=export_texture(params.get('Tex0') or n.get('Texture'))
            if n.tag=='Model' and not tex:return
            for key in list(params):
                if key.startswith('Tex'):params.pop(key)
            axes=n.find('TrackScale');axis=[frames(axes.find(a+'Scale')) if axes is not None else [] for a in 'XYZ']
            if axes is not None and axes.get('YZCopyFromX')=='TRUE':axis=[axis[0]]*3
            f=n.find('TrackFixPoint');r=n.find('TrackRotate')
            layers.append({'type':n.tag,'name':n.get('Name'),'pos':[-pos[0],pos[1],pos[2]],'mesh':mesh,'texture':tex,
                'delay':float(n.get('FxStartTime','0')),'life':max(.05,float(n.get('FxLifeSpan','1'))),'loop':n.get('InheritEndLessPlay')=='TRUE',
                'blend':int(n.get('TransparentMode',n.get('BlendMode','0'))),'radius':float(n.get('Radius',n.get('MinRadius','1'))),
                'direction':value(n.get('Direction','0,1,0')),'dirType':int(n.get('DirType','0')),'forward':value(f.get('Forward','0,0,1,0'))[:3] if f is not None else None,
                'scale':frames(n.find('ScaleFrame')),'axes':axis,'color':frames(n.find('ColorFrame')),'particleColor':frames(n.find('ColorFramePar')),
                'rotation':{'axis':value(r.get('AxesDir','0,1,0')),'start':float(r.get('StartAngle','0')),'end':float(r.get('EndAngle','0')),'time':float(r.get('TimeLen','1'))} if r is not None else None,
                'params':params,'tracks':tracks,'fps':float(n.get('SprSpeedRate','1')),'pps':min(40,float(n.get('ParticlesPerSecond','10'))),
                'particleLife':float(n.get('MaxSpriteLifespan','.5')),'particleRadius':float(n.get('MaxRadius','2')),
                'emissionRadius':frames(n.find('EmissionRadiusFrame')),'velocity':frames(n.find('MaxSpriteVelocityFrame')),
                'particleScale':frames(n.find('SpriteScaleFrame')),'gravity':frames(n.find('GravityFrame')),
                'trailWidth':float(n.get('TrailWidth','3'))})
        for child in n:
            if child.tag in ('Dummy','Model','Sprite','ParticleSystem','PolyTube','FxGroup'):visit(child,pos)
    visit(root,[0,0,0]);return {'source':raw,'layers':layers}

FX={
 'fireCast':'huoyanxiongxiong/mz_hyxx_cast.sfx',
 'fireFly':'huoyanxiongxiong/hyxx_1fly.sfx',
 'fireHit':'huoyanxiongxiong/hyxx_emit_wuzhenping.sfx',
 'boltCast':'shenfengwuying/sfwy_cast.sfx',
 'boltFly':'shenfengwuying/n_ddsfwy_fly.sfx',
 'boltHit':'shenfengwuying/n_ddsfwy_hit01.sfx',
 'shieldBorn':'tongtongjiahu/n_ttjh_shield_born.sfx',
 'shieldIdle':'tongtongjiahu/n_ttjh_shield_idle.sfx',
 'shieldHit':'tongtongjiahu/n_ttjh_shield_hit01.sfx',
 'shieldEnd':'tongtongjiahu/n_ttjh_shield_end.sfx',
}
fx={k:export_fx('fx/effect/card/skill/'+v) for k,v in FX.items()}
for key,name in {'stoneBorn':'sdcd_born_new','stoneAttack':'sdcd_skill01_new','stoneHit':'sdcd_skill01_hit','stoneTaunt':'sdcd_ridicule_area','stoneGuard':'sdcd_hudun01','stoneGuardEnd':'sdcd_hudun01_end','stoneDie':'sdcd_die'}.items():
    fx[key]=export_fx('fx/effect/monster/shidunchudong/'+name+'.sfx')
fx['stoneCast']=export_fx('fx/effect/card/summon/common/mz_ty_yellow_cast_loop_c.sfx')
(OUT/'effects.json').write_text(json.dumps(fx,ensure_ascii=False,separators=(',',':')))
clips={}
for sex in ['male','female']:
    clips[sex]={}
    for name in ['idle','walk','run','idle_battle_mz01','skill_kscsx_c','skill_zhx02_c','skill_qfskx_c']:
        _,_,key,error=convert((sex,name))
        if error:raise RuntimeError((sex,name,error))
        compact(CACHE/(key+'.json'));clips[sex][name]=json.loads((PACKED/(key+'.json')).read_text())
    (OUT/('motions-'+sex+'.json')).write_text(json.dumps(clips[sex],separators=(',',':')))
cards=table('card');skills=table('skill');skillmap=table('card_skill_skill');art=json.JSONDecoder().raw_decode((ROOT/'theme/spell-cards.js').read_text().split('=',1)[1])[0]
spec=[]
for cid,name,kind,color in [('1113','火焰熊熊','fire','#ff9f50'),('1012','神锋无影','bolt','#b7d978'),('1081','统统加护','shield','#84d9f0'),('1002','石礅出动','stone','#d2b47b')]:
    row=cards[cid];skill=skills[str(skillmap[str([int(cid),1])]['skill_id'])];entry=next(x for x in art if x['id']==cid)
    cover=next(x for x in entry['media'] if x[0]=='图片');p=ROOT/cover[2];dest=OUT/('card-'+cid+p.suffix);shutil.copyfile(p,dest)
    spec.append({'id':cid,'name':name,'kind':kind,'color':color,'cost':row['cost'],'art':'duel/'+dest.name,'action':skill['cast_action'][0],
                 'castTime':skill['cast_time']/1000,'releaseTime':skill['skill_effect'][0][0]/1000,'sourceSkill':skillmap[str([int(cid),1])]['skill_id']})
(OUT/'catalog.json').write_text(json.dumps({'scene':'duel/arena.glb','camera':'duel/camera.json','stone':'duel/stone.json','cards':spec,'sourceLevel':1,'sourceScene':'scene/pvp_juedou/pvp_juedou1v1.scn','notes':'Native meshes, textures and animation. Prototype combat handlers; not a complete original engine.'},ensure_ascii=False,indent=2))
print(json.dumps({'effects':len(fx),'layers':sum(len(v['layers']) for v in fx.values()),'meshes':len(meshes),'textures':len(textures),'missing':sorted(set(missing)),'bytes':sum(p.stat().st_size for p in OUT.iterdir() if p.is_file())},ensure_ascii=False))
