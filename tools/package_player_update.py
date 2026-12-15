from pathlib import Path
import zipfile,hashlib,json
ROOT=Path(__file__).resolve().parents[1];SOURCE=ROOT/'release-build/updates-source';OUT=ROOT/'release-build/runtime';OUT.mkdir(exist_ok=True)
files=sorted(p for p in SOURCE.rglob('*') if p.is_file());volume=0;archive=None;total=0;result={}
def close():
 global archive
 if archive:
  archive.close();p=Path(archive.filename);result[p.name]=hashlib.sha256(p.read_bytes()).hexdigest();print(p.name,p.stat().st_size,flush=True);archive=None
for p in files:
 if archive is None or archive.fp.tell()>90*1024*1024:
  close();volume+=1;archive=zipfile.ZipFile(OUT/f'player-actions-20261124-{volume:02}.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=6)
 archive.write(p,p.relative_to(SOURCE))
close()
manifest=ROOT/'scripts/runtime-assets.json';d=json.loads(manifest.read_text());d.update(result);manifest.write_text(json.dumps(d,indent=2)+'\n')
print('COMPLETE',len(result),'packs',flush=True)
