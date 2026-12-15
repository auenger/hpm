import json
from pathlib import Path
import struct
import re

root=Path(__file__).resolve().parents[1]
ed=root/'editable'
files={}
for kind,folder,ext,src in [('mesh','models','.glb','.mesh'),('texture','textures','.png','.astc'),('skeleton','skeletons','.json','.skeleton')]:
    base=ed/folder
    files[kind]=sorted(str(p.relative_to(base).with_suffix(src)) for p in base.rglob('*'+ext))
types=('character','partner','items','canon','monster','original','other')
files['motion']=sorted(str(p.relative_to(root/'originals')) for t in types for p in (root/'originals/model'/t).rglob('*.rawanimation'))
def table(name):return json.loads((root/'configs'/(name+'.json')).read_text())
labels=json.loads((root/'configs.js').read_text().split(';window.itemLabels=')[1][:-1])
items,role,woods,wands,owls=map(table,['item','role_dress','wand_wood','wand','item_owl'])
by_mesh={};links={}
for art,matches in labels.items():
    for label,table_name,idx in matches:
        if table_name=='wand_wood':
            pairs=[('wand_wood',idx,woods.get(idx,{}))]
        else:
            item=items.get(idx,{})
            if item.get('type')!=200:continue
            mini=str(item.get('mini_type'))
            if item.get('sub_type')==101 and mini in wands:
                wid=str(wands[mini]['wood']);pairs=[('wand',mini,wands[mini]),('wand_wood',wid,woods.get(wid,{}))]
            elif item.get('sub_type')==103 and mini in owls:pairs=[('item_owl',mini,owls[mini])]
            elif mini in role:pairs=[('role_dress',mini,role[mini])]
            else:continue
        for n,k,record in pairs:
            rel=links.setdefault(art,[]);value=[label,n,k]
            if value not in rel:rel.append(value)
            for key in ['model','model_low','gim','hm_gim','model_tex']:
                value=record.get(key)
                if isinstance(value,str) and value.startswith('model/'):
                    p=Path(value.lower())
                    if p.suffix=='.gim': by_mesh.setdefault(str(p.with_suffix('.mesh')),label)
                    if p.suffix in ('.tga','.png'):by_mesh.setdefault(str(p.with_suffix('.astc')),label)
(root/'workshop-data.js').write_text('window.editableFiles='+json.dumps(files,ensure_ascii=False)+';window.partLabels='+json.dumps(by_mesh,ensure_ascii=False)+';')
(root/'item-links.js').write_text('window.itemLinks='+json.dumps(links,ensure_ascii=False)+';')
print({k:len(v) for k,v in files.items()},'named parts',len(by_mesh),'art-linked records',len(links))
