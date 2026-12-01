const kind = node => node?.comfyClass ?? node?.type;
const addedOutputs = [['secondary_video', 'VIDEO'], ['use_h3', 'BOOLEAN'],
  ['prepared_references', 'CARTWHEEL_PREPARED_REFERENCES'], ['edited_camera_video', 'VIDEO']];

export function ensureComparisonOutput(prepare) {
  for (const [i, [name, type]] of addedOutputs.entries()) {
    if (!prepare.outputs?.some(output => output.name === name) && prepare.outputs?.length === 7 + i) prepare.addOutput(name, type);
  }
}

// Only upgrade the legacy Prepare → Compare link. Custom sources stay intact.
export function routeComparisonCamera(node) {
  if (kind(node) !== 'CartwheelCompareVideos') return false;
  const input = node.inputs?.findIndex(socket => socket.name === 'camera_video') ?? -1;
  if (input < 0 || node.inputs[input].link == null) return false;
  const prepare = node.getInputNode?.(input);
  if (kind(prepare) !== 'CartwheelPrepareVideoReferences') return false;
  const origin = prepare.outputs?.find(output => output.links?.includes(node.inputs[input].link));
  if (origin?.name !== 'control_video') return false;
  ensureComparisonOutput(prepare);
  const slot = prepare.outputs.findIndex(output => output.name === 'edited_camera_video');
  if (slot < 0) return false;
  prepare.connect(slot, node, input);
  return true;
}
