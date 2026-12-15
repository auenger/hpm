"""Retarget each configured wand pose and salute into the web player's imported bind frames."""
from editable import ROOT,SOURCE,DEST,FLIP
from core.npk.neox_anim import Animation,Skeleton,Clip,quaternion_matrices
from pathlib import Path
import numpy as np
import json,struct,base64,hashlib
woods=json.load(open(ROOT/'configs/wand_wood.json'))
names=['idle_hl','pvp_salute_sz_hl','zx_sayhello','idle_dance']
def quats(r):
    # Largest quaternion component determines the numerically stable branch.
    x,y,z=r[...,0,0],r[...,1,1],r[...,2,2]
    diag=np.stack((1+x-y-z,1-x+y-z,1-x-y+z,1+x+y+z),-1);ii=diag.argmax(-1)
    q=np.zeros(diag.shape)
    for i in range(4):
        mask=ii==i
        if not mask.any():continue
        a=r[mask];den=2*np.sqrt(np.maximum(diag[mask,i],1e-15))
        if i==3:
            out=np.stack([a[:,2,1]-a[:,1,2],a[:,0,2]-a[:,2,0],a[:,1,0]-a[:,0,1],den**2/4],-1)
        else:
            j,k=(i+1)%3,(i+2)%3;out=np.zeros((len(a),4));out[:,i]=den**2/4;out[:,j]=a[:,i,j]+a[:,j,i];out[:,k]=a[:,i,k]+a[:,k,i];out[:,3]=a[:,k,j]-a[:,j,k]
        q[mask]=out/den[:,None]
    q/=np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-12)
    sign=np.where((q[1:]*q[:-1]).sum(-1,keepdims=True)<0,-1,1);q[1:]*=np.cumprod(sign,axis=0)
    return q
result={};out=DEST/'wear'
for sex in ['male','female']:
    result[sex]={};b=(DEST/(sex+'-player.glb')).read_bytes();n=struct.unpack_from('<I',b,12)[0];d=json.loads(b[20:20+n]);binary=b[28+n:]
    rest={};parents={}
    for node in d['nodes']:
        for ch in node.get('children',[]):parents[d['nodes'][ch]['name']]=node['name']
    for skin in d['skins']:
        ac=d['accessors'][skin['inverseBindMatrices']];v=d['bufferViews'][ac['bufferView']]
        inv=np.frombuffer(binary,dtype='<f4',count=len(skin['joints'])*16,offset=v.get('byteOffset',0)+ac.get('byteOffset',0)).reshape(-1,4,4).transpose(0,2,1)
        rest.update({d['nodes'][idx]['name']:np.linalg.inv(mat) for idx,mat in zip(skin['joints'],inv)})
    folder=next((SOURCE/'model/character'/sex).glob('animations_'+sex+'_fenli_*'))
    for name in names:
        p=folder/(name+'.rawanimation')
        if not p.exists():
            desc=folder/(name+'.animation')
            if desc.exists():
                import xml.etree.ElementTree as ET
                dep=ET.parse(desc).find('.//Dependency/FileName')
                if dep is not None:p=(folder/dep.get('Value').replace(chr(92),'/')).resolve()
        if not p.is_file():continue
        a=Animation(p.read_bytes());sk=Skeleton((p.parent/a.skeleton_path.replace(chr(92),'/')).read_bytes());clip=Clip(name,a,sk)
        frames=clip.frame_count;count=len(sk.bone_names)
        def mats(pos,q,scale):
            mm=np.broadcast_to(np.eye(4),pos.shape[:-1]+(4,4)).copy()
            mm[...,:3,:3]=quaternion_matrices(q.reshape(-1,4)).reshape(pos.shape[:-1]+(3,3))*scale[...,None,:];mm[...,:3,3]=pos;return mm
        rw=mats(sk.positions,sk.rotations,sk.scales);aw=mats(clip.positions,clip.rotations,clip.scales)
        for j,par in enumerate(sk.parents):
            if par>=0:rw[j]=rw[par]@rw[j];aw[:,j]=aw[:,par]@aw[:,j]
        mapped={};tracks=[]
        for j,src in enumerate(sk.bone_names):
            bn=src.lower().replace(' ','_')
            if bn not in rest or abs(np.linalg.det(rw[j]))<1e-9:continue
            mapped[bn]=FLIP@aw[:,j]@np.linalg.inv(rw[j])@FLIP@rest[bn]
        for bone,W in mapped.items():
            parent=parents.get(bone);pw=mapped.get(parent,rest.get(parent,np.eye(4)));det=np.linalg.det(pw)
            if np.any(np.abs(det)<1e-10):continue
            local=np.linalg.inv(pw)@W;rot=local[:,:3,:3];scale=np.maximum(np.linalg.norm(rot,axis=1),1e-8);scale[:,0]*=np.where(np.linalg.det(rot)<0,-1,1)
            for prop,val in [('position',local[:,:3,3]),('quaternion',quats(rot/scale[:,None,:])),('scale',scale)]:
                if not np.isfinite(val).all():continue
                if np.max(abs(val-val[0]))<1e-5:val=val[:1]
                tracks.append([bone,prop,base64.b64encode(val.astype('<f4').tobytes()).decode()])
        key='w'+hashlib.sha1((sex+name).encode()).hexdigest()[:16]
        (out/(key+'.js')).write_text('window.wearResource('+json.dumps(key)+','+json.dumps([frames,clip.frame_rate,tracks],separators=(',',':'))+');');result[sex][name]=key

resources={}
for sex,names in result.items():
 for key in names.values():
  p=out/(key+'.js');target=ROOT/'theme/motion-assets'/p.name;target.parent.mkdir(exist_ok=True);target.write_bytes(p.read_bytes());resources[key]='theme/motion-assets/'+p.name
(ROOT/'theme/motion-data.js').write_text('window.nativeMotions='+json.dumps(result)+';window.motionResources='+json.dumps(resources)+';')
print({k:len(v) for k,v in result.items()})
