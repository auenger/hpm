"""Bounded-error keyframe reduction; preserves native timing and slerp interpolation."""
from pathlib import Path
from multiprocessing import Pool
import numpy as np,json,base64,time
ROOT=Path(__file__).resolve().parents[1];SRC=ROOT/'release-build/action-cache';OUT=ROOT/'release-build/action-compact';OUT.mkdir(exist_ok=True)
def predict(first,last,t,quaternion):
 if not quaternion:return first+(last-first)*t[:,None]
 dot=np.dot(first,last)
 if dot<0:last=-last;dot=-dot
 dot=np.clip(dot,-1,1)
 if dot>.9995:
  result=first+(last-first)*t[:,None];return result/np.linalg.norm(result,axis=1)[:,None]
 angle=np.arccos(dot);return (np.sin((1-t)*angle)[:,None]*first+np.sin(t*angle)[:,None]*last)/np.sin(angle)
def simplify(values,tolerance,quat=False):
 n=len(values)
 if n<2:return np.array([0])
 if np.max(np.linalg.norm(values-values[0],axis=1))<=tolerance:return np.array([0])
 keep={0,n-1};stack=[(0,n-1)]
 while stack:
  a,b=stack.pop()
  if b-a<=1:continue
  prediction=predict(values[a],values[b],np.arange(1,b-a)/(b-a),quat)
  diff=np.linalg.norm(values[a+1:b]-prediction,axis=1)
  if quat:diff=np.minimum(diff,np.linalg.norm(values[a+1:b]+prediction,axis=1))
  j=int(diff.argmax());error=diff[j]
  if error>tolerance:
   i=a+1+j;keep.add(i);stack.extend([(a,i),(i,b)])
 return np.array(sorted(keep))
def compact(path):
 target=OUT/path.name
 if target.exists():return path.stat().st_size,target.stat().st_size
 frames,fps,tracks=json.loads(path.read_text());new=[]
 for name,prop,raw in tracks:
  values=np.frombuffer(base64.b64decode(raw),dtype='<f4').reshape(-1,4 if prop=='quaternion' else 3)
  keep=simplify(values,0.0003 if prop=='quaternion' else 0.001 if prop=='position' else 0.0001,prop=='quaternion')
  track=[name,prop,base64.b64encode(values[keep].astype('<f4').tobytes()).decode()]
  if len(keep)>1:track.append(base64.b64encode((keep/fps).astype('<f4').tobytes()).decode())
  new.append(track)
 target.write_text(json.dumps([frames,fps,new],separators=(',',':')));return path.stat().st_size,target.stat().st_size
if __name__=='__main__':
 import sys
 paths=list(SRC.glob('*.json'));paths=paths[:int(sys.argv[1])] if len(sys.argv)>1 else paths
 before=after=0
 with Pool(4) as pool:
  for i,(a,b) in enumerate(pool.imap_unordered(compact,paths)):
   before+=a;after+=b
   if i%100==0:print(i+1,'/',len(paths),'MiB',round(before/1048576),'=>',round(after/1048576),flush=True)
 print('COMPLETE',len(paths),'MiB',round(before/1048576),'=>',round(after/1048576),flush=True)
