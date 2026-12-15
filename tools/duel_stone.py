"""Export the original stone soldier, including native bind poses and all animation frames."""
from pathlib import Path
import base64, io, json, struct, xml.etree.ElementTree as ET
import numpy as np
from PIL import Image
from editable import ROOT, SOURCE, DEST, FLIP, Document, mesh_glb, save_glb
from player_motion_library import quats
from core.npk.neox_anim import Animation, Skeleton, Clip, quaternion_matrices

OUT=ROOT/'site/duel'; BASE=SOURCE/'model/monster/shidunchudong'
ACTIONS={'born':'born','idle':'idle','run':'run','attack':'skill_1','taunt':'skill_3_2','hit':'hit','die':'die'}
def matrices(pos,q,scale):
    m=np.broadcast_to(np.eye(4),pos.shape[:-1]+(4,4)).copy()
    m[...,:3,:3]=quaternion_matrices(q.reshape(-1,4)).reshape(pos.shape[:-1]+(3,3))*scale[...,None,:]
    m[...,:3,3]=pos
    return m

def export_part(name):
    native=BASE/(name+'.mesh');mesh_glb(native)
    path=(DEST/'models'/native.relative_to(SOURCE)).with_suffix('.glb')
    raw=path.read_bytes();size=struct.unpack_from('<I',raw,12)[0]
    b=Document();d=b.doc=json.loads(raw[20:20+size]);b.buf=bytearray(raw[28+size:])
    parents={ch:i for i,n in enumerate(d['nodes']) for ch in n.get('children',[])}
    skin=d['skins'][0];ac=d['accessors'][skin['inverseBindMatrices']];v=d['bufferViews'][ac['bufferView']]
    inv=np.frombuffer(b.buf,dtype='<f4',count=len(skin['joints'])*16,offset=v.get('byteOffset',0)+ac.get('byteOffset',0)).copy().reshape(-1,4,4).transpose(0,2,1)
    rest={d['nodes'][i]['name']:np.linalg.inv(m) for i,m in zip(skin['joints'],inv)}
    byname={n['name']:i for i,n in enumerate(d['nodes'])}
    d['animations']=[];durations={}
    for label,action in ACTIONS.items():
        desc=BASE/'animations_shidunchudong_new'/(action+'.animation')
        p=desc.parent/ET.parse(desc).find('.//Dependency/FileName').get('Value').replace('\\','/')
        a=Animation(p.read_bytes());sk=Skeleton((p.parent/a.skeleton_path.replace('\\','/')).read_bytes());clip=Clip(label,a,sk)
        rw=matrices(sk.positions,sk.rotations,sk.scales);aw=matrices(clip.positions,clip.rotations,clip.scales)
        for i,par in enumerate(sk.parents):
            if par>=0:rw[i]=rw[par]@rw[i];aw[:,i]=aw[:,par]@aw[:,i]
        mapped={}
        for i,n in enumerate(sk.bone_names):
            n=n.lower().replace(' ','_')
            if n in rest and abs(np.linalg.det(rw[i]))>1e-9:mapped[n]=FLIP@aw[:,i]@np.linalg.inv(rw[i])@FLIP@rest[n]
        assert len(mapped)>=35,(name,action,len(mapped))
        times=b.accessor(np.arange(clip.frame_count,dtype=float)/clip.frame_rate,'SCALAR',bounds=True)
        single=b.accessor(np.array([0.]),'SCALAR',bounds=True)
        animation={'name':label,'samplers':[],'channels':[]}
        for n,W in mapped.items():
            parent=parents.get(byname[n]);parent_name=d['nodes'][parent]['name'] if parent is not None else ''
            pw=mapped.get(parent_name,rest.get(parent_name,np.eye(4)));local=np.linalg.inv(pw)@W
            rot=local[:,:3,:3];scale=np.maximum(np.linalg.norm(rot,axis=1),1e-8);scale[:,0]*=np.where(np.linalg.det(rot)<0,-1,1)
            for prop,val,kind in [('translation',local[:,:3,3],'VEC3'),('rotation',quats(rot/scale[:,None,:]),'VEC4'),('scale',scale,'VEC3')]:
                if np.max(abs(val-val[0]))<1e-5:val=val[:1]
                animation['channels'].append({'sampler':len(animation['samplers']),'target':{'node':byname[n],'path':prop}})
                animation['samplers'].append({'input':single if len(val)==1 else times,'output':b.accessor(val,kind),'interpolation':'LINEAR'})
        d['animations'].append(animation);durations[label]=(clip.frame_count-1)/clip.frame_rate
    for img in d.get('images',[]):
        from urllib.parse import unquote
        p=(path.parent/unquote(img.pop('uri'))).resolve();im=Image.open(p);im.thumbnail((1024,1024));stream=io.BytesIO();im.save(stream,'PNG')
        b.buf.extend(bytes(-len(b.buf)%4));idx=len(d['bufferViews']);d['bufferViews'].append({'buffer':0,'byteOffset':len(b.buf),'byteLength':len(stream.getvalue())});b.buf.extend(stream.getvalue())
        img.update(bufferView=idx,mimeType='image/png')
    d['extras']={'source':str(native.relative_to(SOURCE)),'animationFolder':'model/monster/shidunchudong/animations_shidunchudong_new','coordinateConversion':'reflect X; retarget each native frame onto this part bind pose'}
    output=OUT/('stone-'+name+'.glb');save_glb(d,b.buf,output)
    print(output.name,output.stat().st_size,durations,flush=True)
    return 'duel/'+output.name,durations

if __name__=='__main__':
    body,durations=export_part('shidunchudong_new');weapon,_=export_part('weapon')
    def table(n):return json.loads((ROOT/'configs'/(n+'.json')).read_text())
    m=table('monster')['1002100'];a=table('attribute')[str(m['attr_id'])];s=table('skill')['1002011']
    rules={'count':2,'limit':table('card')['1002']['summon_num_limit'],'hp':a['hp'],'damage':a['atk'],'speed':a['move_speed'],'radius':5,'attackRange':s['atk_radius'],'attackPeriod':s['skill_cd']/1000,'hitDelay':s['skill_effect'][0][0]/1000,'birthTime':durations['born'],'deathTime':durations['die'],'tauntRadius':table('skill_effect')['10021001']['range_param'][0],'tauntDuration':table('buff')['1002010']['last']/1000,'reduction':table('buff_effect')['10020001']['extra_params'][0],'tauntEvery':4,'formation':[-25,25]}
    (OUT/'stone.json').write_text(json.dumps({'name':'石礅出动','parts':[body,weapon],'scale':m['scale'],'rules':rules,'durations':durations,'sources':{'card':1002,'monster':1002100,'attribute':1002100,'normalAttack':1002011,'tauntEffect':10021001,'reductionBuff':1002010,'ai':'ai_1002 / logic_id 10313'},'notes':'Original mesh, texture, bind poses and animation frames. Native numerical values; target selection, navigation and four-attack taunt scheduling reconstructed for training.'},ensure_ascii=False,indent=2))
    scene=ET.parse(SOURCE/'scene/pvp_juedou/pvp_juedou1v1.scn')
    cam=next(c for c in scene.findall('.//PresetCameras/Camera') if c.get('Name')=='camera_duel_pc_1v1')
    transform=list(map(float,cam.get('Transform').split(',')))
    (OUT/'camera.json').write_text(json.dumps({'source':'scene/pvp_juedou/pvp_juedou1v1.scn','name':cam.get('Name'),'fov':float(cam.get('Fov')),'near':float(cam.get('Near')),'far':float(cam.get('Far')),'position':[-transform[12],transform[13],transform[14]],'forward':[-transform[8],transform[9],transform[10]],'nativeTransform':transform,'campForwardDegrees':[90,270],'notes':'Native perspective and side-view direction; distance and framing adapt to browser HUD and viewport.'},indent=2))
