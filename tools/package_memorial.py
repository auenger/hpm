"""Pack local artwork, player exports, and playable media without changing their relative paths."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'release-build/packs'
LIMIT=240*1024**2

def media_files():
    for name in ['pictures','sprites','animated','films','theme/previews','editable']:
        yield name.replace('/','-'),(p for p in (ROOT/name).rglob('*') if p.is_file() and not p.name.startswith('.'))
    yield 'download-pictures',(p for p in (ROOT/'downloads').glob('*/pictures/**/*') if p.is_file() and p.suffix.lower() in {'.png','.webp','.jpg','.gif'})
    video=set()
    for name in ['films.js','media-extra.js']:
        rows=json.JSONDecoder().raw_decode((ROOT/name).read_text().split('=',1)[1])[0]
        video.update(ROOT/r[1] for r in rows if r[1].endswith('.mp4'))
    yield 'movies',sorted(video)
    formats={'.astc','.mesh','.gim','.skeleton','.rawanimation','.animation','.animconfig','.sfx','.mb','.mtg','.mvar','.atlas','.png','.gif','.jpg','.webp'}
    yield 'original-art',(p for p in (ROOT/'originals').rglob('*') if p.suffix.lower() in formats or (p.suffix=='.json' and 'animation/spine/' in p.as_posix()))

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    for category,files in media_files():
        archive=None
        count=size=0
        for path in sorted(files):
            n=path.stat().st_size
            if archive is None or size+n>LIMIT:
                if archive:archive.close();dest.with_suffix('.partial').rename(dest)
                count+=1;dest=OUT/f'{category}-{count:03}.zip'
                archive=ZipFile(dest.with_suffix('.partial'),'w',ZIP_DEFLATED,compresslevel=1);size=0
            archive.write(path,path.relative_to(ROOT));size+=n
        if archive:archive.close();dest.with_suffix('.partial').rename(dest)
        print(category,count,flush=True)
if __name__=='__main__':main()
