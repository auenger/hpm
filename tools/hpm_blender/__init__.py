"""Import the game's native sampled bone motion onto an HPM player armature."""
bl_info={'name':'HPM · 魔法觉醒原始动作','author':'HPM Archive','version':(1,0,0),'blender':(4,2,0),'category':'Import-Export'}
from pathlib import Path
import re
import bpy
import numpy as np
from bpy_extras.io_utils import ImportHelper
from mathutils import Matrix
from .neox_anim import Animation, Skeleton, Clip, quaternion_matrices

BASIS=np.array([[-1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1]],float)
def key(n):return n.strip().lower().replace(' ','_')

def world_matrices(local,parents):
    result=np.empty_like(local)
    for i,p in enumerate(parents):
        if p>=i:raise ValueError('Non-topological skeleton order')
        result[i]=result[p]@local[i] if p>=0 else local[i]
    return result

def apply_clip(arm,path,scene):
    data=Animation(path.read_bytes())
    sp=(path.parent/data.skeleton_path.replace(chr(92),'/')).resolve()
    if not sp.is_file():raise ValueError('缺少配套骨骼 '+str(sp))
    sk=Skeleton(sp.read_bytes());clip=Clip(path.stem,data,sk,loop=False)
    src={key(name):i for i,name in enumerate(sk.bone_names)}
    pose=arm.pose.bones
    matched=[(b,src[key(b.name)]) for b in pose if key(b.name) in src]
    if not matched:raise ValueError('所选骨架与动作没有同名骨骼')
    rest=np.tile(np.eye(4),(len(sk.parents),1,1))
    rest[:,:3,:3]=quaternion_matrices(sk.rotations)*sk.scales[:,None,:];rest[:,:3,3]=sk.positions
    worlds=world_matrices(rest,sk.parents)
    matched=[(b,i) for b,i in matched if np.isfinite(worlds[i]).all() and abs(np.linalg.det(worlds[i]))>1e-12]
    if not matched:raise ValueError('没有有效的绑定姿势')
    corrections={b.name:np.linalg.inv(worlds[i])@np.linalg.inv(BASIS)@np.array(b.bone.matrix_local) for b,i in matched}
    # Blender's glTF importer adjusts bone axes. Convert model-space motion into each imported bone's rest frame.
    restrel={b.name:np.array(b.parent.bone.matrix_local.inverted()@b.bone.matrix_local if b.parent else b.bone.matrix_local) for b in pose}
    invrel={n:np.linalg.inv(m) for n,m in restrel.items()}
    orig_action=arm.animation_data.action if arm.animation_data else None
    if orig_action:orig_action.use_fake_user=True
    arm.animation_data_create();action=bpy.data.actions.new(path.stem);action.use_fake_user=True
    arm.animation_data.action=action
    order=sorted(pose,key=lambda b:len(b.parent_recursive))
    fps=max(1,round(clip.frame_rate));scene.render.fps=fps;scene.render.fps_base=fps/clip.frame_rate
    for b in pose:b.matrix_basis=Matrix.Identity(4)
    previous={}
    for frame in range(clip.frame_count):
        local=np.tile(np.eye(4),(len(sk.parents),1,1))
        local[:,:3,:3]=quaternion_matrices(clip.rotations[frame])*clip.scales[frame,:,None,:]
        local[:,:3,3]=clip.positions[frame]
        sw=world_matrices(local,sk.parents)
        poses={b.name:BASIS@sw[i]@corrections[b.name] for b,i in matched}
        for b in order:
            pw=poses.get(b.parent.name) if b.parent else None
            if b.name not in poses:
                poses[b.name]=(pw@restrel[b.name] if pw is not None else restrel[b.name])
                continue
            local=poses[b.name] if pw is None else np.linalg.solve(pw,poses[b.name])
            transform=Matrix(invrel[b.name]@local)
            loc,quat,scale=transform.decompose()
            if b.name in previous:quat.make_compatible(previous[b.name])
            previous[b.name]=quat.copy()
            b.rotation_mode='QUATERNION';b.location=loc;b.rotation_quaternion=quat;b.scale=scale
            for prop in ('location','rotation_quaternion','scale'):
                b.keyframe_insert(data_path=prop,frame=frame+1,group=b.name)
    if hasattr(action,'fcurves'):
        for curve in action.fcurves:
            for point in curve.keyframe_points:point.interpolation='LINEAR'
    scene.frame_start=1;scene.frame_end=max(1,clip.frame_count);scene.frame_set(1)
    return action,len(matched)

class HPM_OT_motion(bpy.types.Operator,ImportHelper):
    bl_idname='import_anim.hpm_motion';bl_label='魔法觉醒骨骼动作 (.rawanimation)'
    filename_ext='.rawanimation'
    filter_glob:bpy.props.StringProperty(default='*.rawanimation',options={'HIDDEN'})
    def execute(self,context):
        arm=context.object
        if arm and arm.type=='MESH':arm=arm.find_armature()
        if not arm or arm.type!='ARMATURE':
            self.report({'ERROR'},'请选择已导入的角色骨架或蒙皮网格');return {'CANCELLED'}
        try:action,count=apply_clip(arm,Path(self.filepath),context.scene)
        except Exception as exc:
            self.report({'ERROR'},str(exc));return {'CANCELLED'}
        self.report({'INFO'},f'{action.name} · {count} 根匹配骨骼');return {'FINISHED'}

class HPM_OT_skeleton(bpy.types.Operator,ImportHelper):
    bl_idname='import_scene.hpm_skeleton';bl_label='魔法觉醒原始骨架 (.skeleton)'
    filename_ext='.skeleton'
    filter_glob:bpy.props.StringProperty(default='*.skeleton',options={'HIDDEN'})
    def execute(self,context):
        path=Path(self.filepath)
        try:
            s=Skeleton(path.read_bytes())
            local=np.tile(np.eye(4),(len(s.parents),1,1))
            local[:,:3,:3]=quaternion_matrices(s.rotations)*s.scales[:,None,:]
            local[:,:3,3]=s.positions
            good=np.isfinite(local).all(axis=(1,2))
            local[~good]=np.eye(4)
            world=BASIS@world_matrices(local,s.parents)@np.linalg.inv(BASIS)
        except Exception as exc:
            self.report({'ERROR'},str(exc));return {'CANCELLED'}
        if context.object and context.object.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.select_all(action='DESELECT')
        data=bpy.data.armatures.new(path.stem);arm=bpy.data.objects.new(path.stem,data)
        context.collection.objects.link(arm);arm.select_set(True);context.view_layer.objects.active=arm
        bpy.ops.object.mode_set(mode='EDIT')
        bones=[]
        extent=max(float(np.ptp(world[:,:3,3],axis=0).max()),.01)
        for i,(name,parent) in enumerate(zip(s.bone_names,s.parents)):
            bone=data.edit_bones.new(key(name))
            bone.head=(0,0,0);bone.tail=(0,extent*.025,0)
            if parent>=0:bone.parent=bones[parent]
            bone.matrix=Matrix(world[i]);bones.append(bone)
        bpy.ops.object.mode_set(mode='OBJECT')
        arm['original_skeleton']=str(path)
        if not good.all():self.report({'WARNING'},f'{int((~good).sum())} 个无效绑定变换已沿用父骨姿势')
        return {'FINISHED'}

def menu(self,context):
    self.layout.operator(HPM_OT_motion.bl_idname,text=HPM_OT_motion.bl_label)
    self.layout.operator(HPM_OT_skeleton.bl_idname,text=HPM_OT_skeleton.bl_label)
def register():
    for cls in (HPM_OT_motion,HPM_OT_skeleton):bpy.utils.register_class(cls)
    bpy.types.TOPBAR_MT_file_import.append(menu)
def unregister():
    bpy.types.TOPBAR_MT_file_import.remove(menu)
    for cls in (HPM_OT_skeleton,HPM_OT_motion):bpy.utils.unregister_class(cls)
