"""Resolve the prop socket against the animation skeleton used for retargeting."""
from editable import FLIP, SOURCE
from core.npk.neox_anim import Animation, Skeleton, quaternion_matrices
import numpy as np


def weapon_bind(sex, socket_matrix):
    folder = next((SOURCE / 'model/character' / sex).glob(f'animations_{sex}_fenli_*'))
    clip = Animation((folder / 'idle.rawanimation').read_bytes())
    skeleton = Skeleton((folder / clip.skeleton_path.replace('\\', '/')).read_bytes())
    names = [name.lower().replace(' ', '_') for name in skeleton.bone_names]
    index = names.index('bip001_prop1')
    rotations = quaternion_matrices(skeleton.rotations)
    world = np.eye(4)
    while index >= 0:
        local = np.eye(4)
        local[:3, :3] = rotations[index] * skeleton.scales[index]
        local[:3, 3] = skeleton.positions[index]
        world = local @ world
        index = skeleton.parents[index]
    return FLIP @ world @ socket_matrix @ FLIP
