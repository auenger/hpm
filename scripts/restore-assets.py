"""Restore the private HPM resource snapshot without overwriting local edits."""
import argparse
import collections
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / 'resources'
CACHE = ROOT / '.asset-cache/restore'
COPY_SIZE = 1024 * 1024


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def local(name):
    path = ROOT / name
    if Path(name).is_absolute() or '..' in Path(name).parts or not path.resolve().is_relative_to(ROOT) or path.is_symlink():
        raise ValueError(f'不安全的资源路径 {name}')
    return path


def rows(full):
    for level in (['web', 'archive'] if full else ['web']):
        with gzip.open(INDEX / (level + '.jsonl.gz'), 'rt', encoding='utf8') as stream:
            for line in stream:
                yield json.loads(line)


def clone(source, target):
    if sys.platform == 'darwin':
        # clonefile shares APFS blocks but keeps future edits independent.
        import ctypes
        target.unlink(missing_ok=True)
        if ctypes.CDLL(None).clonefile(os.fsencode(source), os.fsencode(target), 0) == 0:
            return
    shutil.copyfile(source, target)


def install(path, sha, size, write):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        write(tmp)
        if tmp.stat().st_size != size or digest(tmp) != sha:
            raise ValueError(f'校验不一致 {path}')
        # Atomic, no replacement even if another process created the path meanwhile.
        os.link(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def remote_assets(catalog):
    project = catalog['repository']
    if project != 'auenger/hpm':
        raise ValueError('仓库与资源清单不匹配')
    result = {}
    data = subprocess.check_output(['gh', 'api', f'repos/{project}/releases', '--paginate', '--slurp'])
    for page in json.loads(data):
        for release in page:
            for asset in release['assets']:
                name = asset['name']
                if catalog['assets'].get(name) == [asset['digest'].removeprefix('sha256:'), asset['size']]:
                    result[name] = asset['id']
    return result


class Packs:
    def __init__(self, catalog):
        self.catalog = catalog
        self.remote = None
        self.ready = {}

    def get(self, name):
        if name in self.ready:
            return self.ready[name]
        if Path(name).name != name or name in ('', '.', '..'):
            raise ValueError(name)
        sha, size = self.catalog['assets'][name]
        path = CACHE / name
        for folder in (ROOT/'release-build/runtime', ROOT/'release-build/videos', ROOT/'.asset-cache', CACHE):
            candidate = folder / name
            if candidate.is_file() and candidate.stat().st_size == size and digest(candidate) == sha:
                self.ready[name] = candidate
                return candidate
        if self.remote is None:
            self.remote = remote_assets(self.catalog)
        if name not in self.remote:
            raise ValueError(f'私有附件不可见或版本不符 {name}，请检查 gh 登录及草稿访问权限')
        print(f'下载 {name} ({size/1e6:.1f} MB)', flush=True)
        endpoint = f"repos/{self.catalog['repository']}/releases/assets/{self.remote[name]}"
        def fetch(tmp):
            for attempt in range(3):
                with tmp.open('wb') as out:
                    # Redirect errors can contain signed URLs. Report only the asset name.
                    proc = subprocess.run(['gh','api',endpoint,'-H','Accept: application/octet-stream'],
                                          stdout=out, stderr=subprocess.DEVNULL)
                if proc.returncode == 0 and tmp.stat().st_size == size and digest(tmp) == sha:
                    return
                print(f'下载或校验失败 {name}，第 {attempt+1}/3 次', file=sys.stderr)
                time.sleep(2 ** attempt)
            raise IOError(f'下载失败 {name}')
        if path.exists():
            raise ValueError(f'缓存校验失败，请移走 {path} 后重试')
        install(path, sha, size, fetch)
        self.ready[name] = path
        return path

    def discard(self, name):
        path = self.ready.pop(name, None)
        if path and path.parent == CACHE:
            path.unlink(missing_ok=True)


def read_raw(stream, offset, length, flags, size):
    stream.seek(offset)
    data = stream.read(length)
    if flags >> 16:
        data = bytes(v ^ ((6+i)&255) for i,v in enumerate(data[:128])) + data[128:]
    codec = flags & 65535
    if codec == 2:
        import lz4.block
        return lz4.block.decompress(data, uncompressed_size=size)
    if codec == 1:
        return zlib.decompress(data)
    if codec != 0:
        raise ValueError(f'不支持的压缩方式 {codec}')
    return data


def restore(packs, pending):
    # Restore the archives before reading files indexed by offset within them.
    chunks = collections.Counter(part for (kind, _),group in pending.items() if kind == 'npk'
                                 for _,_,src,_ in group for part,_,_ in src[1])
    for (kind, name), group in sorted(pending.items(), key=lambda item: ('git text asset zip npk raw'.split().index(item[0][0]), item[0][1])):
        source = None
        if kind == 'zip':
            source = zipfile.ZipFile(packs.get(name))
        elif kind == 'raw':
            source = local(name).open('rb')
        try:
            for sha, size, src, paths in group:
                def write(tmp):
                    if kind == 'git':
                        clone(local(name), tmp)
                    elif kind == 'asset':
                        clone(packs.get(name), tmp)
                    elif kind == 'text':
                        tmp.write_bytes(src[1].encode())
                    elif kind == 'zip':
                        with source.open(src[2]) as member, tmp.open('wb') as out:
                            shutil.copyfileobj(member, out, COPY_SIZE)
                    elif kind == 'raw':
                        tmp.write_bytes(read_raw(source, *src[2:], size))
                    elif kind == 'npk':
                        with tmp.open('wb') as out:
                            for part, offset, length in src[1]:
                                with packs.get(part).open('rb') as stream:
                                    stream.seek(offset)
                                    while length:
                                        buf = stream.read(min(length,COPY_SIZE))
                                        if not buf:
                                            raise EOFError(part)
                                        out.write(buf)
                                        length -= len(buf)
                    else:
                        raise ValueError(kind)
                first = local(paths[0])
                install(first, sha, size, write)
                for path in paths[1:]:
                    install(local(path), sha, size, lambda tmp: clone(first,tmp))
                if kind == 'npk':
                    for part,_,_ in src[1]:
                        chunks[part] -= 1
                        if not chunks[part]:
                            packs.discard(part)
        finally:
            if source:
                source.close()
        if kind in ('asset','zip'):
            packs.discard(name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full',action='store_true',help='包含原始包、解包原件及宣传片素材')
    parser.add_argument('--check',action='store_true',help='只校验本地文件，不联网')
    parser.add_argument('--remote',action='store_true',help='只检查远端附件清单')
    args = parser.parse_args()
    catalog = json.loads((INDEX/'packs.json').read_text())
    if args.remote:
        remote = remote_assets(catalog)
        missing = sorted(set(catalog['assets']) - remote.keys())
        print(f'远端已验证 {len(remote)}/{len(catalog["assets"])}', *missing[:10])
        return int(bool(missing))
    pending = collections.defaultdict(list)
    count = absent = conflicts = 0
    for sha, size, src, paths in rows(args.full):
        needs = []
        for path in paths:
            p = local(path)
            count += 1
            if not p.exists():
                needs.append(path)
                absent += 1
                if args.check and absent <= 5:
                    print('缺少',path)
            elif p.stat().st_size != size or digest(p) != sha:
                conflicts += 1
                if conflicts <= 10:
                    print('本地文件有差异，已保留', path)
            else:
                src = ['git',path]
        if needs and not args.check:
            key = src[1] if src[0] not in ('npk','text') else ''
            pending[src[0],key].append((sha,size,src,needs))
    print(f'检查 {count} 个路径，缺少 {absent} 个，有差异 {conflicts} 个',flush=True)
    if args.check or conflicts:
        return int(bool(absent or conflicts))
    if any(kind=='raw' for kind,_ in pending):
        import lz4.block
    restore(Packs(catalog), pending)
    print(f'恢复并校验 {absent} 个文件')
    return 0


if __name__ == '__main__':
    sys.exit(main())
