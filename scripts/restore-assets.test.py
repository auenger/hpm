"""Offline round-trip tests for the branch resource layout."""
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile
import zlib

spec = importlib.util.spec_from_file_location('restore', Path(__file__).with_name('restore-assets.py'))
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


def sha(data):
    return hashlib.sha256(data).hexdigest()


class RestoreTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        r.ROOT = Path(tmp.name).resolve()
        r.CACHE = r.ROOT / '.asset-cache/restore'
        r.CACHE.mkdir(parents=True)
        self.catalog = {'assets': {}}

    def cache(self, name, data):
        (r.CACHE/name).write_bytes(data)
        self.catalog['assets'][name] = [sha(data), len(data)]

    def test_cross_volume_and_duplicate(self):
        data = b'local sample' * 30
        packed = zlib.compress(data)
        self.cache('a', b'other'+packed[:3])
        self.cache('b', packed[3:])
        src = ['npk', [['a',5,3],['b',0,len(packed)-3]]]
        raw = ['raw','archive/input.npk',0,len(packed),1]
        r.restore(r.Packs(self.catalog), {
            ('raw',raw[1]): [(sha(data),len(data),raw,['originals/a','originals/b'])],
            ('npk',''): [(sha(packed),len(packed),src,[raw[1]])],
        })
        r.local('originals/a').write_bytes(b'changed')
        self.assertEqual(r.local('originals/b').read_bytes(),data)
        self.assertFalse(list(r.CACHE.iterdir()))

    def test_zip_and_conflict(self):
        data = b'scene'
        with zipfile.ZipFile(r.CACHE/'z','w') as out:
            out.writestr('file',data)
        self.cache('z',(r.CACHE/'z').read_bytes())
        r.restore(r.Packs(self.catalog), {('zip','z'): [(sha(data),len(data),['zip','z','file'],['scene'])]})
        with self.assertRaises(FileExistsError):
            r.install(r.local('scene'),sha(b'new'),3,lambda p:p.write_bytes(b'new'))
        self.assertEqual(r.local('scene').read_bytes(),data)

    def test_reject_escape_and_corruption(self):
        for path in ('../bad','/tmp/bad'):
            with self.assertRaises(ValueError):
                r.local(path)
        with self.assertRaises(ValueError):
            r.install(r.local('broken'),sha(b'good'),4,lambda p:p.write_bytes(b'oops'))
        self.assertFalse(r.local('broken').exists())


if __name__ == '__main__':
    unittest.main()
