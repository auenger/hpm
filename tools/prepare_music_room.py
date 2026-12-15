"""Prepare local viewer files from the HPM archive."""
from editable import SOURCE, DEST, mesh_glb, model
import numpy as np
import subprocess, tempfile
from pathlib import Path
sets={'sixueyuan/erqi':'sxyjj02_chuanghu sxyjj02_shujia sxyjj02_penzai sxyjj02_huaping', 'jiaju_jiaoshou':'jjzhanbu_chuanghu jjzhanbu_chuanghu_waijing','zhukongjian':'wskj_zhu_01 wskj_zhu_d_01 wskj_xk_01 wskj_xk_d_01 gudiangangqin gudianjita maotouyingyouxiang','star':'xkwh_xingkonggangqin xkwh_bilu xkwh_guizi01 xkwh_guizi02 xkwh_shafa01 xkwh_shafa02 xkwh_ditan xkwh_luodideng xkwh_xingxingdiaodeng xkwh_shuijing','common':'heqipapi_changshafa lawenkelao_ditan lawenkelao_xiaochazhuo heqipapi_shafa'}
for folder,names in sets.items():
 for name in names.split():
  p=SOURCE/'levelsets_model/furniture/themes'/folder/(name+'.mesh')
  mesh_glb(p)
  a=np.array(model(p).position)
  print(name,a.min(0).round(1),a.max(0).round(1),flush=True)
# Fundamental pitches of the 36 streams in this local bank, in stream order.
notes=[68,75,83,80,49,62,81,60,79,69,67,66,48,55,74,63,71,54,72,50,58,61,51,56,73,52,57,82,70,78,64,65,53,77,76,59]
target=DEST/'piano'
target.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
 wav=Path(tmp)/'key.wav'
 for i,note in enumerate(notes,1):
  out=target/f'{note}.mp3'
  if out.exists():continue
  subprocess.run(['vgmstream-cli','-s',str(i),'-o',wav,SOURCE/'wwise/vst_piano_default_media.bnk'],check=True,stdout=subprocess.DEVNULL)
  subprocess.run(['ffmpeg','-loglevel','error','-i',wav,'-t','9','-af','afade=t=out:st=7:d=2','-b:a','128k',out],check=True)
