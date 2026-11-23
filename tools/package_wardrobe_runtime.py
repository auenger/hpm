import hashlib,json,re,zipfile
from pathlib import Path
paths=set(Path('editable/wear').glob('*.js'))
paths.update(Path('editable/dorms').glob('*.glb'))
for sex in ['male','female']:
 for ext in ['glb','blend']:paths.add(Path('editable')/(sex+'-player.'+ext))
paths.update(Path('editable/portraits').glob('*'));paths.add(Path('editable/hpm_blender.zip'))
for f in ['index.html','theme/dorm.css','theme/wardrobe-art.js','theme/wardrobe-details.js','wear-catalog.js','makeup-catalog.js','theme/appearance-colors.js','theme/dressing.js','theme/dorm.js','workshop.js']:
 for match in re.findall(r'(?:downloads|pictures|sprites|archive|configs)/[\w./-]+\.(?:webp|png|jpg|ttf|json)',Path(f).read_text()):
  if Path(match).is_file():paths.add(Path(match))
paths.update(Path('configs')/(n+'.json') for n in ['role_face','face_shape','hair_color','face_eyetype','face_eyebrow','face_eyecolor','face_skincolor'])
out=Path('release-build/runtime');out.mkdir(exist_ok=True,parents=True);parts=[];size=0;arc=None
for p in sorted(paths):
 if not arc or size+p.stat().st_size>160*1024**2:
  if arc:arc.close()
  path=out/f'wardrobe-runtime-{len(parts)+1:02}.zip';parts.append(path);arc=zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED,compresslevel=2);size=0
 arc.write(p);size+=p.stat().st_size
if arc:arc.close()
Path('tools/runtime-assets.json').write_text(json.dumps({p.name:hashlib.file_digest(p.open('rb'),'sha256').hexdigest() for p in parts},indent=2)+'\n')
print(len(parts),len(paths),flush=True)
