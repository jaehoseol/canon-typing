const PATTERN = /^([A-Ga-g])([#b]?)(-?\d+)$/;
const SEMITONE = [9, 11, 0, 2, 4, 5, 7]; // A B C D E F G

/** "F#5", "Bb3", "C4" 같은 음 이름 → MIDI 번호 (C4 = 60) */
export function parseNote(name: string): number {
  const m = PATTERN.exec(name.trim());
  if (!m) throw new Error(`Bad note name: ${name}`);
  let semi = SEMITONE[m[1].toUpperCase().charCodeAt(0) - 65];
  if (m[2] === '#') semi++;
  else if (m[2] === 'b') semi--;
  return (parseInt(m[3], 10) + 1) * 12 + semi;
}

/** 공백으로 구분된 음 이름들 → MIDI 번호 배열 */
export function parseNotes(names: string): number[] {
  const t = names.trim();
  return t === '' ? [] : t.split(/\s+/).map(parseNote);
}
