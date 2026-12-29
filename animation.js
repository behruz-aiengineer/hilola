
function computeStages(progress) {
  const p = Math.min(1, Math.max(0, progress));
  const t1 = smoothstep(0.0, 0.55, p);
  const t2 = smoothstep(0.5, 1.0, p);
  return { progress: p, t1, t2 };
}
function stageIndex(p) {
  if (p < 0.25) return 0;
  if (p < 0.5) return 1;
  if (p < 0.75) return 2;
  return 3;
}
function stageLabel(i) {
  return ['Universe', 'Gathering', 'Heart', 'Flower'][i] || 'Universe';
}
