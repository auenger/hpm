"""Dress the two starter armatures in the local Gryffindor uniform configuration."""
from pathlib import Path
import re
import bpy,bmesh
root=Path(__file__).resolve().parents[1];ed=root/'editable'
for sex,group in [('male','boy'),('female','girl')]:
    file=ed/(sex+'-player.blend');bpy.ops.wm.open_mainfile(filepath=str(file))
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    body=next(o for o in bpy.context.scene.objects if o.type=='MESH')
    if any('成衣' in o.name for o in bpy.context.scene.objects):continue
    bm=bmesh.new();bm.from_mesh(body.data);drop=[]
    for i,mat in enumerate(body.data.materials):
        nodes=[n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
        for n in nodes:
            name=n.image.name.lower();raw=bpy.path.abspath(n.image.filepath).replace(chr(92),'/');print(sex,i,name,raw,flush=True)
            if 'clothes' in raw or 'scarf' in raw or 'clothes' in name or 'scarf' in name:drop.append(i)
            if '/low/' in raw:
                hd=Path(re.sub(r'_(128|256|512)(?=\.png$)','',raw.replace('/low/','/high/')))
                if hd.is_file():n.image=bpy.data.images.load(str(hd),check_existing=True)
    if len(set(drop))!=2:raise ValueError('Expected two removable uniform slots')
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES')
    bm.to_mesh(body.data);bm.free();body.data.update()
    for slot,stem in [('clothes',sex+'_clothes_25_xueyuan'),('scarf',sex+'_scarf_08_chengjiu')]:
        base=Path('model/character/appearance')/group/'high'/slot/stem
        glb=ed/'models'/base/(stem+'.glb');existing=set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(glb))
        added=set(bpy.context.scene.objects)-existing
        for obj in added:
            if obj.type!='MESH':continue
            obj.name='成衣 · '+stem
            mw=obj.matrix_world.copy();obj.parent=arm;obj.matrix_world=mw
            for m in obj.modifiers:
                if m.type=='ARMATURE':m.object=arm
            if slot=='clothes':
                tex=ed/'textures'/base/(stem+'_01.png')
                for mat in obj.data.materials:
                    for n in mat.node_tree.nodes:
                        if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(tex),check_existing=True)
        for obj in added:
            if obj.type=='ARMATURE':bpy.data.objects.remove(obj,do_unlink=True)
    bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.context.scene.frame_set(1)
    bpy.ops.file.pack_all();bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(file))
