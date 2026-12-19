import assert from 'node:assert/strict';
import { test } from 'node:test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const piano = require('../../media/piano.js') as {
  renderNote(midi: number, sampleRate: number): Float32Array;
  MAX_VOICES: number;
};

const SR = 44100;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** 특정 주파수 성분의 세기 (Goertzel) */
function power(x: Float32Array, from: number, to: number, f: number): number {
  const w = (2 * Math.PI * f) / SR;
  const c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = from; i < to; i++) {
    const s = x[i] + c * s1 - s2;
    s2 = s1; s1 = s;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}

test('합성한 음의 높이가 맞다: 반음 아래·위보다 해당 음이 가장 강하다', () => {
  for (const midi of [38, 45, 62, 69, 78, 90]) {
    const x = piano.renderNote(midi, SR);
    const a = Math.floor(0.05 * SR), b = Math.floor(1.05 * SR);
    const f = hz(midi);
    const here = power(x, a, b, f);
    assert.ok(here > power(x, a, b, f * Math.pow(2, -1 / 12)) * 5, `midi ${midi}: 반음 아래보다 약함`);
    assert.ok(here > power(x, a, b, f * Math.pow(2, 1 / 12)) * 5, `midi ${midi}: 반음 위보다 약함`);
  }
});

test('길이·크기·끝처리: 2.5~6초, 최대 0.9, NaN 없음, 끝은 0으로 사라진다', () => {
  for (const midi of [38, 62, 90]) {
    const x = piano.renderNote(midi, SR);
    assert.ok(x.length >= 2.5 * SR && x.length <= 6.0 * SR + 1);
    let peak = 0;
    for (const v of x) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(Math.abs(peak - 0.9) < 1e-4, `peak=${peak}`);
    assert.ok(Math.abs(x[0]) < 1e-9); // 어택이 0에서 시작 (-0 일 수 있다)
    assert.ok(Math.abs(x[x.length - 1]) < 1e-3);
  }
});

test('같은 음은 언제나 같은 소리(해머 노이즈 시드 고정), 낮은 음이 더 오래 울린다', () => {
  assert.deepEqual(piano.renderNote(60, SR), piano.renderNote(60, SR));
  assert.ok(piano.renderNote(38, SR).length > piano.renderNote(90, SR).length);
});

test('48kHz에서도 만들어진다 (실제 오디오 장치 샘플레이트)', () => {
  const x = piano.renderNote(69, 48000);
  assert.ok(x.length > 2.5 * 48000);
  assert.ok(x.every(Number.isFinite));
});

test('동시 발음 한도는 Java 믹서와 같은 48', () => {
  assert.equal(piano.MAX_VOICES, 48);
});
