"""Range-quantized delta tracks. All native frames and timing are retained."""
from pathlib import Path
from multiprocessing import Pool
import numpy as np,json,base64
ROOT=Path(__file__).resolve().parents[1];SRC=ROOT/'release-build/action-cache';OUT=ROOT/'release-build/action-packed';OUT.mkdir(exist_ok=True)
def compact(path):
 target=OUT/path.name
 if target.exists():return path.stat().st_size,target.stat().st_size
 frames,fps,tracks=json.loads(path.read_text());new=[]
 for name,prop,raw in tracks:
  width=4 if prop=='quaternion' else 3
  values=np.frombuffer(base64.b64decode(raw),dtype='<f4').reshape(-1,width).astype(np.float64)
  if len(values)==1:new.append([name,prop,raw]);continue
  low=values.min(0);step=(values.max(0)-low)/65535
  unit=np.rint(np.divide(values-low,step,out=np.zeros_like(values),where=step>0)).astype(np.int32)
  # Range quantization error is bounded per channel; no frames are dropped.
  rebuilt=low+unit*step
  assert np.all(np.abs(rebuilt-values)<=step/2+1e-8)
  delta=np.concatenate((unit[:1],np.diff(unit,axis=0))).astype('<u2')
  new.append([name,prop,base64.b64encode(delta.tobytes()).decode(),{'min':low.tolist(),'step':step.tolist()}])
 target.write_text(json.dumps([frames,fps,new],separators=(',',':')));return path.stat().st_size,target.stat().st_size
if __name__=='__main__':
 paths=list(SRC.glob('*.json'));before=after=0
 with Pool(4) as pool:
  for i,(a,b) in enumerate(pool.imap_unordered(compact,paths)):
   before+=a;after+=b
   if i%200==0:print(i+1,'/',len(paths),'MiB',round(before/1048576),'=>',round(after/1048576),flush=True)
 print('COMPLETE',len(paths),'MiB',round(before/1048576),'=>',round(after/1048576),flush=True)
