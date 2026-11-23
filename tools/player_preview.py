import base64
from pathlib import Path
import bpy
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from hpm_blender import apply_clip
root=Path(__file__).resolve().parents[1]
for sex in ['female','male']:
    bpy.ops.wm.open_mainfile(filepath=str(root/'editable'/(sex+'-player.blend')))
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    idle=arm.animation_data.action
    folder=next((root/'originals/model/character'/sex).glob('animations_'+sex+'_fenli_*'))
    for motion in ('walk','run','idle_battle_mz01'):
        apply_clip(arm,folder/(motion+'.rawanimation'),bpy.context.scene)
    arm.animation_data.action=idle
    bpy.context.scene.frame_set(1)
    dest=root/'editable'/(sex+'-player.glb')
    bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_animations=True,export_animation_mode="ACTIONS",export_frame_range=False)
    (dest.with_suffix('.js')).write_text('window.loadStarter("'+base64.b64encode(dest.read_bytes()).decode()+'");')
