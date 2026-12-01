# Scene objects and visibility

The camera editor supports static primitive props for shot planning and video guidance. It is not a scene-modeling, physics, or object-animation system.

## Editing

**Add primitive** offers Cube, Sphere, Cylinder, Cone, Pyramid, Half sphere, and Torus, with at most ten objects. Each starts centered at the world origin with identity rotation and unit scale. Labels use Shape 1…N in list order; stored IDs remain stable. Selection starts in Move mode. Floating controls run left to right: Move, Rotate, Resize, Undo, Redo, Duplicate, Delete. Undo/Redo shares the editor’s scene history, including camera edits; one completed gizmo drag records one step.

A completed click on a shape or its label selects it; a drag starting on a shape remains available for scene navigation. Clicking empty scene space deselects it; a navigation drag, including one that returns to its starting point, keeps it selected. The click threshold is five CSS pixels. `F` frames the selected shape in the inspection view. Camera and shape gizmos cannot both be active. Cancelled drags, lost pointer capture, and window blur finish at the last displayed transform, release navigation, and record one Undo step. Shared Undo/Redo waits until an active transform finishes.

Actor labels, shape labels, and attached shape toolbars share one depth order based on the inspection camera, updated while orbiting or playing. Selection does not force a far-away label in front. Labels retain their projected anchors and can overlap; the viewport clips their edges.

## Visibility and rendering

The eye menu lists actors and shapes. New entries start visible. Hidden items are absent from the edited camera, depth, normal, and pose output where applicable; in the inspection view they appear at 25% of their normal opacity. Hiding an actor does not remove its animation or change the chosen camera target.

Visible shapes appear in the edited camera, depth, and normal passes. The clip-wide adaptive depth range considers actors and visible shapes intersecting the sampled camera views. Fisheye views use conservative prop bounds. Calibration stays within the render transport’s 100,000 m maximum; sampling is not an exhaustive visibility guarantee. Pose metadata counts visible mapped actors, and reference preparation rejects a pass with none. The pose pass contains recognized actor skeletons only. Alpha-masked materials retain their cutout threshold when ghosted. Preview redraws and scrubbing are suspended while export owns the scene, and transform guides remain excluded from every output pass. Geometry, materials, and cached ghost materials are reused or disposed when objects change; editing a shape does not recalculate the authored camera path.

## Saved data

`settings.hidden_actors` is a list of valid actor numbers. `settings.scene_shapes` is a list of up to ten records:

```json
{
  "id": "shape-1",
  "type": "cube",
  "visible": true,
  "position": [0, 0, 0],
  "quaternion": [0, 0, 0, 1],
  "scale": [1, 1, 1]
}
```

Types are `cube`, `sphere`, `cylinder`, `cone`, `pyramid`, `hemisphere`, and `torus`. Positions use world-space meters, rotations use XYZW quaternions, and scale is positive XYZ. IDs match `[A-Za-z0-9_-]{1,80}` and must be unique. Validation accepts finite coordinates within ±100,000 m, scales from 0.01 to 10,000, and quaternions within 0.01 of unit length, normalized on acceptance. Missing transforms use the defaults above. Unknown record fields are omitted.

Both fields belong to the scene, outside individual camera-block recipes. Camera selection, split/delete/fill, per-camera reset, and LLM camera edits preserve them. Prop and visibility edits during an LLM request do not invalidate its camera result; applying or undoing that result preserves those live scene edits. Changes to motion or camera inputs still invalidate the request. Reset scene clears them; unrelated new motion starts with its own settings. Named snapshots and exported `editor_recipe` retain them for round-trip editing. Older scenes lacking these fields open with all actors visible and no shapes.

Sampled camera animation remains a camera-only export. The Blender import helper does not reconstruct primitive geometry or actor visibility. No collision avoidance or LLM obstacle-aware path planning is guaranteed for these props.
