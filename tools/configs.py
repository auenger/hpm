"""Decode indexed, sharded player / story configuration and associate item artwork."""
import csv
import json
import re
import zlib
from pathlib import Path

import lz4.block
import msgpack

root = Path(__file__).resolve().parents[1]
db = root / "originals/dbx_new"
dest = root / "configs"
dest.mkdir(exist_ok=True)
def read_table(name):
    def unpack(data):
        return msgpack.unpackb(data,strict_map_key=False,object_pairs_hook=lambda pairs: {json.dumps(k,ensure_ascii=False) if isinstance(k,list) else k:v for k,v in pairs})
    idx = unpack(zlib.decompress((db/(name+'.dbxhz')).read_bytes()))
    shards = {}
    result = {}
    for key,(offset,size,*part) in idx.items():
        shard = part[0] if part else 0
        if shard not in shards:
            file = name+('_'+str(shard) if shard else '')+'.dbxz'
            shards[shard] = zlib.decompress((db/file).read_bytes())
        result[str(key)] = unpack(lz4.block.decompress(shards[shard][offset:offset+size]))
    return result

irows=list(csv.DictReader((root/'inventory.tsv').open(),delimiter='\t'))
paths=sorted({r['extracted_file'][10:] for r in irows if r['extracted_file'].startswith('originals/')})
(root/'originals.js').write_text('window.originalPaths='+json.dumps(paths,ensure_ascii=False)+';')
allpaths=set(paths)
catalog=[]
titles={}
languages={}
for name in ['name_text_cn','language_text_cn','item_text_cn']:
    for key, row in read_table(name).items():
        if row.get('text_cn'): languages[key]=row['text_cn']
tables = re.compile(r'(^item$|(^|_)(wand|owl|pet|animal|cloth|clothes|clothing|hat|hair|cloakroom|fashion|makeup|face|broom|dress|robe|accessory|appearance|wear|eyebrow|earring|skincolor|task|quest|mission|story|diary|cutscene|partner)(_|$)|^role_|^freshman_)')
errors=[]
for header in sorted(db.glob('*.dbxhz')):
    name=header.stem
    try:
        rows=read_table(name)
        payload=json.dumps(rows,ensure_ascii=False,indent=1)
    except Exception as exc:
        errors.append([name,str(exc)]);continue
    target=dest/(name+'.json')
    target.write_text(payload)
    (dest/"view").mkdir(exist_ok=True)
    (dest/"view"/(name+".js")).write_text("window.configRows="+json.dumps(rows,ensure_ascii=False,separators=(",",":"))+";")
    catalog.append([name,str(target.relative_to(root)),len(rows)])
    if name in ('item','wand_wood'):
        for key,row in rows.items():
            label=languages.get(row.get('name',''),'')
            if not label:continue
            for field in ('ui_res','battle_pic','icon_path','small_icon_path','store_icon_path','preview_image'):
                value=row.get(field)
                if not isinstance(value,str) or not value.startswith('image/'):continue
                p=str(Path(value).with_suffix('.astc')).lower()
                if p not in allpaths:continue
                entries=titles.setdefault(p,[])
                if [label,name,key] not in entries:entries.append([label,name,key])
priority=['wand','wand_wood','wand_core','wand_length','wand_flexibility','role_dress','role_face','face_hairtype','hair_color','pet_root','pet_costume','item_owl','item']
catalog.sort(key=lambda row:(priority.index(row[0]) if row[0] in priority else 100 if tables.search(row[0]) else 200,row[0]))
(root/'configs.js').write_text('window.tables='+json.dumps(catalog,ensure_ascii=False)+';window.itemLabels='+json.dumps(titles,ensure_ascii=False)+';')
(root/'config-unresolved.json').write_text(json.dumps(errors,ensure_ascii=False))
print('tables',len(catalog),'rows',sum(x[2] for x in catalog),'art-linked',len(titles),'errors',errors[:16])
