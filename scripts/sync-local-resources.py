"""Snapshot App resource files only. Run from any directory with Python 3.11+."""
import csv, hashlib, json, pickle, struct, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
docs = Path.home()/'Library/Containers/com.netease.harrypotter/Data/Documents'
class Manifest(pickle.Unpickler):
    def find_class(self, *args):
        raise ValueError("Unexpected object in file list")

def digest(path, kind='sha256'):
    with path.open('rb') as f:
        return hashlib.file_digest(f,kind).hexdigest()

def snapshot():
    version = (docs/'version').read_text().strip()
    if not version.replace('.', '').isdigit():
        raise ValueError(version)
    dst = root/'downloads'/('app-'+version)
    with (docs/'version_file_list').open('rb') as f:
        plan = {e['file']:e for e in Manifest(f).load() if e['file'].startswith('res/') or e['file'].startswith('res_') or e['file']=='res.npk'}
    names = set(plan) | {'version','version_file_list','res/resdb','res.npk'}
    names.update(str(p.relative_to(docs)) for p in docs.glob('res*/**/*.npk'))
    rows, missing, invalid, differing = {}, [], [], []
    old = {r['sha256'] for r in csv.DictReader((root/'archive-sha256.tsv').open(),delimiter='\t')}
    for name in sorted(names):
        if '..' in Path(name).parts or Path(name).is_absolute():
            raise ValueError(name)
        src, out = docs/name, dst/name
        if not src.resolve().is_relative_to(docs.resolve()) or not out.resolve().is_relative_to(dst.resolve()):
            raise ValueError(name)
        origin = 'documents'
        if not src.is_file() and name.startswith('res/'):
            src = Path('/Applications/client.app/Wrapper/client.app')/name
            origin = 'bundle'
        if not src.is_file():
            missing.append(name)
            continue
        entry = plan.get(name)
        if entry and (src.stat().st_size != entry['size'] or digest(src,'md5') != entry['md5']):
            differing.append(name)
        if src.suffix=='.npk':
            with src.open('rb') as f:
                header=f.read(24)
            if len(header)!=24 or header[:4]!=b'NXPK' or struct.unpack_from('<I',header,20)[0]+28*struct.unpack_from('<I',header,4)[0]!=src.stat().st_size:
                invalid.append(name)
                continue
        sha = digest(src)
        if not out.exists() or digest(out)!=sha:
            out.parent.mkdir(parents=True,exist_ok=True)
            tmp = out.with_name(out.name+'.part')
            subprocess.run(['cp','-c',src,tmp],check=True)
            if digest(tmp)!=sha:
                invalid.append(name)
                continue
            tmp.replace(out)
        rows[name] = dict(sha256=sha,bytes=out.stat().st_size,known=sha in old,origin=origin)
    report=dict(files=rows,missing=missing,invalid=invalid,differing=differing)
    tmp=dst/'snapshot.tmp'
    tmp.write_text(json.dumps(report,indent=2,ensure_ascii=False))
    tmp.replace(dst/'snapshot.json')
    print(dst,len(rows),sum(e['bytes'] for e in rows.values()),'new packs',sum(n.endswith('.npk') and not e['known'] for n,e in rows.items()),'missing',len(missing),'invalid',len(invalid),invalid[:5], "differing",len(differing))
if __name__=='__main__':
    snapshot()
