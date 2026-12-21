import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gains } from '../src/audio/gains';
import { CanonPlayer } from '../src/player';
import { createCanonInD } from '../src/score/canonInD';
import { parseNote, parseNotes } from '../src/score/noteName';
import { distinctNotes } from '../src/score/score';

const ref = JSON.parse(readFileSync(join(__dirname, '../../test/fixtures/canon-reference.json'), 'utf8')) as {
  name: string; steps: number[][]; gains: number[][];
};

test('음 이름 → MIDI 번호', () => {
  assert.equal(parseNote('C4'), 60);
  assert.equal(parseNote('A4'), 69);
  assert.equal(parseNote('F#5'), 78);
  assert.equal(parseNote('Bb3'), 58);
  assert.equal(parseNote('d2'), 38);
  assert.deepEqual(parseNotes('D4 F#4 A4'), [62, 66, 69]);
  assert.deepEqual(parseNotes('  '), []);
  assert.throws(() => parseNote('H4'), /Bad note name/);
});

test('내장 캐논 악보가 Java 원본(CanonInD.java)과 한 음도 다르지 않다', () => {
  const s = createCanonInD();
  assert.equal(s.name, ref.name);
  assert.equal(s.steps.length, 65);
  assert.deepEqual(s.steps.map((x) => [...x]), ref.steps);
});

test('화음 음량이 Java 원본(CanonPlayer.gains)과 같다', () => {
  const s = createCanonInD();
  s.steps.forEach((step, i) => {
    const g = gains(step);
    assert.equal(g.length, ref.gains[i].length);
    g.forEach((v, k) => assert.ok(Math.abs(v - ref.gains[i][k]) < 1e-6, `step ${i} note ${k}: ${v} vs ${ref.gains[i][k]}`));
  });
});

test('음량: 선율 > 베이스 > 가운데 음, 음이 많을수록 작아진다', () => {
  const g = gains([50, 62, 66, 78]); // 베이스 / 가운데 / 가운데 / 선율
  assert.ok(g[3] > g[0] && g[0] > g[1]);
  assert.equal(g[1], g[2]);
  assert.ok(gains([60, 64, 67, 72, 76, 79])[5] < gains([60, 64])[1]);
  assert.deepEqual(gains([]), []);
});

test('플레이어: 순서대로 연주하고 끝나면 처음으로 돌아간다', () => {
  const p = new CanonPlayer(createCanonInD());
  const first = p.next();
  assert.equal(first.step, 1);
  assert.equal(first.total, 65);
  assert.deepEqual([...first.notes], ref.steps[0]);
  for (let i = 2; i <= 65; i++) assert.equal(p.next().step, i);
  assert.equal(p.position(), 0);
  assert.deepEqual([...p.next().notes], ref.steps[0]); // 66번째 키 = 다시 1번째 박자
  p.restart();
  assert.equal(p.next().step, 1);
});

test('악보에 나오는 음 목록은 중복 없이 오름차순', () => {
  const d = distinctNotes(createCanonInD());
  assert.deepEqual(d, [...new Set(d)].sort((a, b) => a - b));
  assert.equal(d[0], 38);
  assert.ok(d.length > 20 && d.length < 60);
});
