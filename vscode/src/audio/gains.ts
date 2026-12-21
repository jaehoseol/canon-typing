/**
 * 화음의 모든 음을 낼 때의 음량. 가장 높은 음(선율)은 또렷하게, 가장 낮은 음(베이스)은 든든하게,
 * 가운데 음들은 약간 작게. 음이 많을수록 전체 음량이 터지지 않도록 줄인다. (CanonPlayer.gains와 동일)
 */
export function gains(notes: readonly number[]): number[] {
  const n = notes.length;
  if (n === 0) return [];
  let lo = 0;
  let hi = 0;
  for (let i = 1; i < n; i++) {
    if (notes[i] < notes[lo]) lo = i;
    if (notes[i] > notes[hi]) hi = i;
  }
  const base = 0.42 / Math.sqrt(n);
  return notes.map((_, i) => base * (i === hi ? 1.0 : i === lo ? 0.85 : 0.6) * 1.6);
}
