"""Build self-contained Blender start files with native player idle Actions."""
import sys
from pathlib import Path
import bpy
from mathutils import Euler
from hpm_blender import apply_clip
root=Path(__file__).resolve().parents[1]
for sex,name in [('male','nanzhu001'),('female','nvzhu004')]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path=root/'editable/models/model/character'/sex/name/(name+'_fenli.glb')
    bpy.ops.import_scene.gltf(filepath=str(path))
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH')
    clip=next((root/'originals/model/character'/sex).glob('animations_*/idle.rawanimation'))
    action,bones=apply_clip(arm,clip,bpy.context.scene)
    assert len(mesh.vertex_groups)>15 and len(arm.data.bones)>100
    assert len(action.fcurves)>100 and bpy.context.scene.frame_end>1
    bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);bpy.context.view_layer.objects.active=arm
    arm.show_in_front=False;arm.data.display_type='STICK'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active;view.region_3d.view_distance=29;view.region_3d.view_location=(0,0,9)
                view.region_3d.view_rotation=Euler((1.5707963,0,0)).to_quaternion()
                view.shading.color_type='TEXTURE';view.overlay.show_overlays=False
    bpy.ops.file.pack_all()
    dest=root/'editable'/(sex+'-player.blend');bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(dest))
    bpy.ops.wm.open_mainfile(filepath=str(dest))
    scene=bpy.context.scene;arm=next(o for o in scene.objects if o.type=='ARMATURE')
    print('VERIFIED',sex,'bones',len(arm.data.bones),'mapped',bones,'frames',scene.frame_end,'packed',sum(i.packed_file is not None for i in bpy.data.images),flush=True)
