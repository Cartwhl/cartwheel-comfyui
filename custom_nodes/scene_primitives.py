"""Validated, static scene props shared by the editor and local render passes."""
import math
import re

SHAPE_TYPES = {'cube', 'sphere', 'cylinder', 'cone', 'pyramid', 'hemisphere', 'torus'}
MAX_SCENE_SHAPES = 10


def validate_scene_shapes(value):
    if not isinstance(value, list) or len(value) > MAX_SCENE_SHAPES:
        raise ValueError(f'A scene supports up to {MAX_SCENE_SHAPES} shapes.')
    result, ids = [], set()
    for shape in value:
        if not isinstance(shape, dict):
            raise ValueError('Scene shapes must contain valid shape settings.')
        identity = shape.get('id')
        if not isinstance(identity, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', identity) or identity in ids:
            raise ValueError('Each shape needs a unique valid ID.')
        ids.add(identity)
        kind = shape.get('type')
        if not isinstance(kind, str) or kind not in SHAPE_TYPES:
            raise ValueError('Choose a supported primitive shape.')
        visible = shape.get('visible', True)
        if type(visible) is not bool:
            raise ValueError('Shape visibility must be true or false.')
        clean = {'id': identity, 'type': kind, 'visible': visible}
        for key, default, length, lower, upper in [
            ('position', [0, 0, 0], 3, -100000, 100000),
            ('quaternion', [0, 0, 0, 1], 4, -1, 1),
            ('scale', [1, 1, 1], 3, .01, 10000),
        ]:
            vector = shape.get(key, default)
            if not isinstance(vector, list) or len(vector) != length or any(
                    type(v) not in {int, float} or not math.isfinite(v) or not lower <= v <= upper for v in vector):
                raise ValueError(f'Shape {key} must contain {length} finite values between {lower} and {upper}.')
            clean[key] = list(vector)
        norm = math.sqrt(sum(v*v for v in clean['quaternion']))
        if abs(norm-1) > .01:
            raise ValueError('Shape rotation must be a normalized quaternion.')
        clean['quaternion'] = [v/norm for v in clean['quaternion']]
        result.append(clean)
    return result
