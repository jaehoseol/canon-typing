import { parseNote, parseNotes } from './noteName';
import { Score } from './score';

/**
 * 파헬벨 '캐논' (D장조) 피아노 편곡 - 간략판. IntelliJ 플러그인의 CanonInD.java와 같은 악보다.
 *
 * 화음 하나 = 2박. 키 한 번 = 1박이므로 화음마다 키 2번.
 * 한 바퀴(8화음) = 키 16번, 총 4바퀴 + 마지막 마침화음 1개 = 65스텝, 끝나면 처음으로.
 */
const BASS = ['D3', 'A2', 'B2', 'F#2', 'G2', 'D2', 'G2', 'A2'];
const TRIAD = [
  'D4 F#4 A4', 'C#4 E4 A4', 'D4 F#4 B4', 'C#4 F#4 A4',
  'D4 G4 B4', 'D4 F#4 A4', 'D4 G4 B4', 'C#4 E4 A4',
];
/** 1·3·4바퀴의 선율 (2분음표) */
const MELODY = ['F#5', 'E5', 'D5', 'C#5', 'B4', 'A4', 'B4', 'C#5'];
/** 2바퀴의 선율 (4분음표 2개씩) */
const PAIRS = [
  ['F#5', 'D5'], ['E5', 'C#5'], ['D5', 'B4'], ['C#5', 'A4'],
  ['B4', 'G4'], ['A4', 'F#4'], ['B4', 'D5'], ['C#5', 'E5'],
];

const join = (...parts: number[][]): number[] => parts.flat().sort((a, b) => a - b);
const bassWithOctave = (i: number): number[] => {
  const b = parseNote(BASS[i]);
  return [b, b + 12];
};
const transpose = (notes: number[], semis: number): number[] => notes.map((n) => n + semis);

export function createCanonInD(): Score {
  const steps: number[][] = [];

  // 1바퀴: 베이스 + 선율 / 화음
  for (let i = 0; i < 8; i++) {
    steps.push(join(bassWithOctave(i), [parseNote(MELODY[i])]));
    steps.push(parseNotes(TRIAD[i]));
  }
  // 2바퀴: 선율이 4분음표로 잘게 움직임
  for (let i = 0; i < 8; i++) {
    steps.push(join(bassWithOctave(i), [parseNote(PAIRS[i][0])]));
    steps.push([parseNote(PAIRS[i][1])]);
  }
  // 3바퀴: 꽉 찬 화음 + 한 옥타브 겹친 선율
  for (let i = 0; i < 8; i++) {
    const m = parseNote(MELODY[i]);
    steps.push(join(bassWithOctave(i), parseNotes(TRIAD[i]), [m, m + 12]));
    steps.push(parseNotes(TRIAD[i]));
  }
  // 4바퀴: 선율을 한 옥타브 올려서 반짝이게
  for (let i = 0; i < 8; i++) {
    const m = parseNote(MELODY[i]) + 12;
    steps.push(join(bassWithOctave(i), [m]));
    steps.push(transpose(parseNotes(TRIAD[i]), 12));
  }
  // 마침화음 (D장조)
  steps.push(parseNotes('D2 D3 D4 F#4 A4 D5 F#5'));

  return { name: 'Pachelbel - Canon in D (simplified)', steps };
}
