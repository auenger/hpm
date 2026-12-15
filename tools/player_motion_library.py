"""Offline native player action inventory, retargeting and static bundle export."""
from editable import ROOT,SOURCE,DEST,FLIP
from core.npk.neox_anim import Animation,Skeleton,Clip,quaternion_matrices
from pathlib import Path
from functools import lru_cache
from multiprocessing import Pool
import numpy as np
import json,struct,base64,hashlib,re,xml.etree.ElementTree as ET,shutil
OUT=ROOT/'release-build/updates-source/theme/action-assets';OUT.mkdir(parents=True,exist_ok=True)
CACHE=ROOT/'release-build/action-cache';CACHE.mkdir(exist_ok=True)
def table(n):return json.loads((ROOT/'configs'/f'{n}.json').read_text())
def loadjs(n):return json.loads((ROOT/n).read_text().split('=',1)[1].split(';',1)[0])
def quats(r):
 x,y,z=r[...,0,0],r[...,1,1],r[...,2,2];diag=np.stack((1+x-y-z,1-x+y-z,1-x-y+z,1+x+y+z),-1);ii=diag.argmax(-1);q=np.zeros(diag.shape)
 for i in range(4):
  mask=ii==i
  if not mask.any():continue
  a=r[mask];den=2*np.sqrt(np.maximum(diag[mask,i],1e-15))
  if i==3:out=np.stack([a[:,2,1]-a[:,1,2],a[:,0,2]-a[:,2,0],a[:,1,0]-a[:,0,1],den**2/4],-1)
  else:
   j,k=(i+1)%3,(i+2)%3;out=np.zeros((len(a),4));out[:,i]=den**2/4;out[:,j]=a[:,i,j]+a[:,j,i];out[:,k]=a[:,i,k]+a[:,k,i];out[:,3]=a[:,k,j]-a[:,j,k]
  q[mask]=out/den[:,None]
 q/=np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-12)
 sign=np.where((q[1:]*q[:-1]).sum(-1,keepdims=True)<0,-1,1);q[1:]*=np.cumprod(sign,axis=0);return q
@lru_cache(None)
def rig(sex):
 b=(DEST/(sex+'-player.glb')).read_bytes();n=struct.unpack_from('<I',b,12)[0];d=json.loads(b[20:20+n]);binary=b[28+n:];rest={};parents={}
 for node in d['nodes']:
  for ch in node.get('children',[]):parents[d['nodes'][ch]['name']]=node['name']
 for skin in d['skins']:
  ac=d['accessors'][skin['inverseBindMatrices']];v=d['bufferViews'][ac['bufferView']]
  inv=np.frombuffer(binary,dtype='<f4',count=len(skin['joints'])*16,offset=v.get('byteOffset',0)+ac.get('byteOffset',0)).reshape(-1,4,4).transpose(0,2,1)
  rest.update({d['nodes'][idx]['name']:np.linalg.inv(mat) for idx,mat in zip(skin['joints'],inv)})
 return rest,parents
@lru_cache(None)
def folder(sex):return next((SOURCE/'model/character'/sex).glob('animations_'+sex+'_fenli_*'))
def resolve(sex,name):
 p=folder(sex)/(name+'.rawanimation');desc=folder(sex)/(name+'.animation')
 if not p.is_file() and desc.is_file():
  dep=ET.parse(desc).find('.//Dependency/FileName')
  if dep is not None:p=(folder(sex)/dep.get('Value').replace('\\','/')).resolve()
 return p if p.is_file() else None

def convert(task):
 sex,name=task;key='w'+hashlib.sha1((sex+name).encode()).hexdigest()[:16];target=CACHE/(key+'.json')
 try:
  if target.is_file():return sex,name,key,None
  p=resolve(sex,name)
  if not p:return sex,name,'','missing animation'
  rest,parents=rig(sex);a=Animation(p.read_bytes());sk=Skeleton((p.parent/a.skeleton_path.replace('\\','/')).read_bytes());clip=Clip(name,a,sk);frames=clip.frame_count
  if frames<2 or not clip.frame_rate:return sex,name,'','empty clip'
  def mats(pos,q,scale):
   mm=np.broadcast_to(np.eye(4),pos.shape[:-1]+(4,4)).copy();mm[...,:3,:3]=quaternion_matrices(q.reshape(-1,4)).reshape(pos.shape[:-1]+(3,3))*scale[...,None,:];mm[...,:3,3]=pos;return mm
  rw=mats(sk.positions,sk.rotations,sk.scales);aw=mats(clip.positions,clip.rotations,clip.scales)
  for j,par in enumerate(sk.parents):
   if par>=0:rw[j]=rw[par]@rw[j];aw[:,j]=aw[:,par]@aw[:,j]
  mapped={};tracks=[]
  for j,src in enumerate(sk.bone_names):
   bn=src.lower().replace(' ','_')
   if bn not in rest or abs(np.linalg.det(rw[j]))<1e-9:continue
   mapped[bn]=FLIP@aw[:,j]@np.linalg.inv(rw[j])@FLIP@rest[bn]
  for bone,W in mapped.items():
   parent=parents.get(bone);pw=mapped.get(parent,rest.get(parent,np.eye(4)))
   if np.any(np.abs(np.linalg.det(pw))<1e-10):continue
   local=np.linalg.inv(pw)@W;rot=local[:,:3,:3];scale=np.maximum(np.linalg.norm(rot,axis=1),1e-8);scale[:,0]*=np.where(np.linalg.det(rot)<0,-1,1)
   for prop,val in [('position',local[:,:3,3]),('quaternion',quats(rot/scale[:,None,:])),('scale',scale)]:
    if not np.isfinite(val).all():raise ValueError('nonfinite '+bone)
    if np.max(abs(val-val[0]))<1e-5:val=val[:1]
    tracks.append([bone,prop,base64.b64encode(val.astype('<f4').tobytes()).decode()])
  if len(mapped)<20:raise ValueError('not player skeleton')
  target.write_text(json.dumps([frames,clip.frame_rate,tracks],separators=(',',':')))
  return sex,name,key,None
 except Exception as e:return sex,name,'',str(e)

def main():
 labels={}
 for f in ['language_text_cn','name_text_cn','item_text_cn','ui_text_cn','old_language_text_cn','language_text_old_cn']:
  for k,v in table(f).items():labels.setdefault(k,v.get('text_cn',k))
 labels.update(ac_sayhello='打招呼',ac_yongbao='拥抱',ac_show_flower='献花',name_20700959='时装彩蛋',name_391088012='收藏姿态')
 art={a[0]:a[1] for f in ['gallery.js','updates.js'] for a in loadjs(f)};rows={};icons={};items=table('item');dresses=table('role_dress');wear=loadjs('wear-catalog.js')
 def icon(path):
  p=ROOT/art.get(str(Path(path or '_').with_suffix('.astc')),'_')
  if not p.is_file():return ''
  key=hashlib.sha1(p.read_bytes()).hexdigest()[:16]+'.webp';icons[key]=p;return 'theme/action-icons/'+key
 def add(anim,name,group,im,loop=False,wand=True,note='',sex=None,item=None):
  if not anim or not re.fullmatch(r'[A-Za-z0-9_]+',anim) or anim=='idle':return
  k=(anim,name,group)
  if k not in rows:rows[k]={'anim':anim,'name':name,'group':group,'icon':im,'loop':loop,'wand':wand,'note':note,'sex':[],'items':[]}
  r=rows[k]
  for s in ([sex] if sex else ['male','female']):
   if resolve(s,anim) and s not in r['sex']:r['sex'].append(s)
  if item and item not in r['items']:r['items'].append(item)
 for q in table('quick_action').values():
  name=labels.get(q['action_name'],q['action_name']) or '时装姿态';group='互动' if q.get('skill_id_invitee') else ('姿态' if q['action_type']==3 else '日常')
  note='双人动作 · 展示当前角色的一侧' if q.get('skill_id_invitee') else ('含道具或场景联动，此处预览角色动作' if q.get('fx_path') or q.get('logic_id') or q['action_type'] in [1,4,5,6,7,8,9] else '')
  im=icon(q['icon'])
  for field,suffix in [('skill_id',''),('loop_anim',' · 持续'),('skill_id_invitee',' · 回应'),('loop_anim_invitee',' · 回应姿态')]:
   names=q.get(field,'').split('|')
   for i,anim in enumerate(names):
    add(anim,name+suffix+(f' {i+1}' if len(names)>1 else ''),group,im,field.startswith('loop') or q['is_anim_loop'] or anim.startswith('idle'),bool(q['wand']),note)
 for w in wear:
  if w['s']!=3 or not w.get('m'):continue
  d=dresses.get(str(items.get(w['id'],{}).get('mini_type')),{});im=icon(items.get(w['id'],{}).get('icon_path'));sex={1:'male',2:'female'}.get(w['sex'])
  for f,suffix in [('idle_action','待机'),('idle_action_2','休闲'),('show_action','展示'),('win_action','胜利'),('preview_emoji_action','互动')]:
   add(d.get(f),w['n']+' · '+suffix,'时装',im,f.startswith('idle'),True,'时装动作预览，保留当前穿搭',sex,w['id'])
 for wood in table('wand_wood').values():
  matched=[r for r in wear if r['s']==101 and r['g']==wood.get('gim')]
  for r in matched:
   im=icon(items.get(r['id'],{}).get('icon_path'))
   for field,suffix in [('battle_idle_action','持杖'),('show_action','致意')]:
    add(wood.get(field),r['n']+' · '+suffix,'魔杖',im,field=='battle_idle_action',True,'魔杖动作预览，保留当前魔杖',item=r['id'])
 for d in table('dance_games').values():
  name=labels.get(d.get('music_name'),d.get('music_name','舞会'));im=icon(d.get('music_pic'))
  for field,suffix in [('inviter_anim','领舞'),('invitee_anim','跟随')]:
   for i,anim in enumerate(d.get(field,[])):add(anim,name+' · '+suffix+(f' {i+1}' if i else ''),'舞会',im,False,False,'双人舞步 · 展示当前角色的一侧')
 merged={}
 for r in rows.values():
  if not r['sex']:continue
  k=(r['anim'],r['group'])
  if k not in merged:r['aliases']=[];merged[k]=r;continue
  v=merged[k]
  if r['name']!=v['name'] and r['name'] not in v['aliases']:v['aliases'].append(r['name'])
  v['sex']=sorted(set(v['sex']+r['sex']));v['items']=list(dict.fromkeys(v['items']+r['items']))
 entries=list(merged.values());tasks=sorted({(sex,r['anim']) for r in entries for sex in r['sex']})
 print('Candidates:',len(entries),'retarget:',len(tasks),'icons:',len(icons),flush=True)
 keys={'male':{},'female':{}};failed=[]
 with Pool(4) as pool:
  for i,(sex,name,key,error) in enumerate(pool.imap_unordered(convert,tasks)):
   if key:keys[sex][name]=key
   else:failed.append([sex,name,error])
   if i%50==0:print('Retargeted',i+1,'/',len(tasks),'failures',len(failed),flush=True)
 for p in OUT.glob('*.json'):p.unlink()
 for p in (OUT.parent/'action-icons').glob('*.webp'):p.unlink()
 bundles={};chunk={};size=0;number=0
 def flush():
  nonlocal chunk,size,number
  if not chunk:return
  raw=json.dumps(chunk,separators=(',',':'));path='motions-'+hashlib.sha256(raw.encode()).hexdigest()[:16]+'.json'
  if len(raw.encode())>=25*1024*1024:raise ValueError('bundle too large '+path)
  (OUT/path).write_text(raw)
  for key in chunk:bundles[key]='theme/action-assets/'+path
  chunk={};size=0;number+=1
 for key in sorted({v for s in keys.values() for v in s.values()}):
  from pack_player_motion import compact, OUT as COMPACT
  compact(CACHE/(key+'.json'))
  raw=(COMPACT/(key+'.json')).read_text()
  if size+len(raw)>8*1024*1024:flush()
  chunk[key]=json.loads(raw);size+=len(raw)
 flush()
 for r in entries:r['sex']=[s for s in r['sex'] if r['anim'] in keys[s]]
 entries=[r for r in entries if r['sex']]
 used={r['icon'].split('/')[-1] for r in entries if r['icon']};iconout=OUT.parent/'action-icons';iconout.mkdir(exist_ok=True)
 for key in used:shutil.copy2(icons[key],iconout/key)
 data={'items':entries,'keys':keys,'bundles':bundles,'sourceCount':len(table('quick_action'))}
 (ROOT/'theme/action-catalog.js').write_text('window.playerMotionCatalog='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
 (ROOT/'release-build/action-audit.json').write_text(json.dumps({'failed':failed,'entries':len(entries),'clips':{s:len(v) for s,v in keys.items()},'bundles':number,'icons':len(used)},ensure_ascii=False,indent=2))
 print('COMPLETE',len(entries),{s:len(v) for s,v in keys.items()},'bundles',number,'failed',failed,flush=True)
if __name__=='__main__':main()
