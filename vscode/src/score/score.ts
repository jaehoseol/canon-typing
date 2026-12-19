/** 악보 = 박자(스텝)마다 동시에 울릴 MIDI 음 번호들. 키 한 번에 한 스텝씩 연주한다. */
export interface Score {
  readonly name: string;
  readonly steps: readonly (readonly number[])[];
}

export function stepAt(score: Score, index: number): readonly number[] {
  return score.steps[index];
}

/** 악보에 한 번이라도 나오는 음 번호(오름차순) — 음색을 미리 만들어 둘 때 쓴다. */
export function distinctNotes(score: Score): number[] {
  const set = new Set<number>();
  for (const step of score.steps) for (const n of step) set.add(n);
  return [...set].sort((a, b) => a - b);
}
