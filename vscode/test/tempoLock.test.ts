import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TempoLock } from '../src/tempoLock';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 어떤 경우에도(단언이 실패해도) 타이머가 남지 않도록 dispose를 보장한다 */
async function withLock(
  opts: { windowMs?: number; clock?: () => number },
  body: (lock: TempoLock, beats: number[]) => void | Promise<void>,
): Promise<void> {
  const beats: number[] = [];
  const lock = new TempoLock(() => beats.push(performance.now()), opts.clock, opts.windowMs);
  try {
    await body(lock, beats);
  } finally {
    lock.dispose();
  }
}

/** 창 0.5초 / 기준 4 키/초 / 300 BPM(200ms 간격): 0.5초 안에 3개를 넘게 치면 잠긴다 */
function fast(lock: TempoLock, bpm = 300): void {
  lock.setEnabled(true);
  lock.setThreshold(4);
  lock.setBpm(bpm);
}

test('기본값: 1 키/초, 80 BPM, 꺼짐', async () => {
  await withLock({}, (lock) => {
    assert.equal(lock.getThreshold(), 1.0);
    assert.equal(lock.getBpm(), 80);
    assert.equal(lock.isEnabled(), false);
  });
});

test('꺼져 있으면 항상 키 입력 모드: 아무리 빨리 쳐도 잠기지 않고 박자도 없다', async () => {
  await withLock({ windowMs: 500 }, async (lock, beats) => {
    for (let i = 0; i < 30; i++) assert.equal(lock.onKey(), true);
    assert.equal(lock.isLocked(), false);
    await sleep(300);
    assert.equal(beats.length, 0);
  });
});

test('느리게 치면 잠기지 않는다', async () => {
  let now = 0;
  await withLock({ windowMs: 500, clock: () => now }, (lock) => {
    fast(lock);
    for (let i = 0; i < 20; i++) { now = i * 300; assert.equal(lock.onKey(), true); }
    assert.equal(lock.isLocked(), false);
  });
});

test('기본 창(2초)과 기본 기준(1 키/초)에서는 2초 안에 3번째 키에서 잠긴다', async () => {
  let now = 0;
  await withLock({ clock: () => now }, (lock) => {
    lock.setEnabled(true);
    now = 0; lock.onKey();
    now = 700; lock.onKey();
    assert.equal(lock.isLocked(), false);
    now = 1400; lock.onKey();
    assert.equal(lock.isLocked(), true);
  });
});

test('빨리 치면 3번째 키에서 잠기고(그 키는 연주), 이후 키는 소리를 내지 않으며 박자는 BPM 간격', async () => {
  await withLock({ windowMs: 500 }, async (lock, beats) => {
    fast(lock);
    assert.equal(lock.onKey(), true); await sleep(100);
    assert.equal(lock.onKey(), true); await sleep(100);
    assert.equal(lock.isLocked(), false);
    assert.equal(lock.onKey(), true);                 // 잠기는 순간의 키는 평소처럼 한 박자
    assert.equal(lock.isLocked(), true);
    for (let i = 0; i < 8; i++) {                     // 계속 빠르게 치는 동안
      await sleep(100);
      assert.equal(lock.onKey(), false);              // 키 입력은 소리를 내지 않는다
    }
    assert.ok(beats.length >= 3 && beats.length <= 5, `beats=${beats.length}`);
    for (let i = 1; i < beats.length; i++) {
      const gap = beats[i] - beats[i - 1];
      assert.ok(gap > 170 && gap < 240, `gap=${gap}`); // 200ms ± 오차
    }
  });
});

test('타이핑을 멈추면 잠금이 풀리고 다시 키 입력 모드', async () => {
  await withLock({ windowMs: 500 }, async (lock, beats) => {
    fast(lock);
    for (let i = 0; i < 3; i++) { lock.onKey(); await sleep(50); }
    assert.equal(lock.isLocked(), true);
    const deadline = performance.now() + 2000;
    while (lock.isLocked() && performance.now() < deadline) await sleep(20);
    assert.equal(lock.isLocked(), false, '멈춘 뒤 잠금이 풀려야 한다');
    const n = beats.length;
    await sleep(450);
    assert.equal(beats.length, n, '풀린 뒤에는 박자가 더 나오면 안 된다');
    assert.equal(lock.onKey(), true);
  });
});

test('잠긴 채로 옵션을 끄면 박자가 멈춘다', async () => {
  await withLock({ windowMs: 500 }, async (lock, beats) => {
    fast(lock);
    for (let i = 0; i < 3; i++) { lock.onKey(); await sleep(50); }
    await sleep(250);
    lock.setEnabled(false);
    assert.equal(lock.isLocked(), false);
    const n = beats.length;
    await sleep(450);
    assert.equal(beats.length, n);
  });
});

test('BPM은 20~300으로 제한된다', async () => {
  await withLock({}, (lock) => {
    lock.setBpm(1000); assert.equal(lock.getBpm(), 300);
    lock.setBpm(1); assert.equal(lock.getBpm(), 20);
    lock.setThreshold(0); assert.equal(lock.getThreshold(), 0.1);
  });
});

test('잠긴 동안 BPM을 바꾸면 새 간격이 바로 적용된다', async () => {
  await withLock({ windowMs: 500 }, async (lock, beats) => {
    fast(lock, 60); // 1000ms 간격
    for (let i = 0; i < 3; i++) { lock.onKey(); await sleep(60); }
    assert.equal(lock.isLocked(), true);
    lock.setBpm(300); // 200ms 간격으로
    const from = performance.now();
    while (performance.now() - from < 900) { await sleep(60); lock.onKey(); }
    assert.ok(beats.length >= 3, `beats=${beats.length}`);
  });
});
