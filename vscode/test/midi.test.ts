import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseMidiScore } from '../src/score/midi';

/** 헤더(format 1, 트랙 1개) + 트랙 하나짜리 SMF를 만든다 */
function smf(events: number[], division = 480): Uint8Array {
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 1, (division >> 8) & 0xff, division & 0xff];
  const len = events.length;
  const trk = [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff, ...events];
  return Uint8Array.from([...head, ...trk]);
}

test('Java가 쓰고 읽은 MIDI 파일을 TypeScript 파서도 똑같이 읽는다', () => {
  const bytes = readFileSync(join(__dirname, '../../test/fixtures/java.mid'));
  const s = parseMidiScore(bytes, 'java.mid');
  assert.deepEqual(s.steps.map((x) => [...x]), [[60], [62, 65, 69], [64], [67, 71, 74, 77], [72]]);
  assert.equal(s.name, 'java');
});

test('거의 같은 시각의 음은 화음으로 묶고, 드럼 채널과 벨로시티 0은 무시한다', () => {
  const s = parseMidiScore(smf([
    0x00, 0x90, 60, 80,        // tick 0   C4
    0x0a, 0x90, 64, 80,        // tick 10  E4 (같은 화음: 40틱 이내)
    0x00, 0x99, 38, 100,       // 드럼
    0x00, 0x90, 99, 0,         // 벨로시티 0 = note off
    0x83, 0x60, 0x90, 67, 80,  // delta 480 → tick 490 G4 (새 스텝)
  ]), 'x.mid');
  assert.deepEqual(s.steps.map((x) => [...x]), [[60, 64], [67]]);
});

test('런닝 스테이터스, 메타·시스템 익스클루시브·프로그램 체인지를 건너뛴다', () => {
  const s = parseMidiScore(smf([
    0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // 템포 메타
    0x00, 0xc0, 0x05,                         // 프로그램 체인지 (데이터 1바이트)
    0x00, 0xf0, 0x03, 0x01, 0x02, 0xf7,       // 시스템 익스클루시브
    0x00, 0x90, 60, 80,
    0x83, 0x60, 62, 80,                       // 런닝 스테이터스 (0x90 생략), delta 480
    0x83, 0x60, 64, 80,
    0x00, 0xff, 0x2f, 0x00,
  ]), 'run.mid');
  assert.deepEqual(s.steps.map((x) => [...x]), [[60], [62], [64]]);
});

test('MIDI가 아닌 파일 / 잘린 파일 / 음이 없는 파일은 오류', () => {
  assert.throws(() => parseMidiScore(Uint8Array.from([1, 2, 3, 4, 5]), 'a.txt'), /Not a valid MIDI file: a\.txt/);
  assert.throws(() => parseMidiScore(new Uint8Array(0), 'empty.mid'), /Not a valid MIDI file/);
  const good = smf([0x00, 0x90, 60, 80]);
  assert.throws(() => parseMidiScore(good.slice(0, good.length - 2), 'cut.mid'), /Not a valid MIDI file/);
  assert.throws(() => parseMidiScore(smf([0x00, 0xff, 0x2f, 0x00]), 'none.mid'), /No notes found in none\.mid/);
});
