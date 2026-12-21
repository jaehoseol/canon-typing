import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTypingChange } from '../src/keyClassifier';

const ch = (text: string, rangeLength = 0) => ({ text, rangeLength });

test('키 한 번으로 볼 수 있는 변화', () => {
  assert.equal(isTypingChange([ch('a')]), true);
  assert.equal(isTypingChange([ch(' ')]), true);
  assert.equal(isTypingChange([ch('한')]), true);
  assert.equal(isTypingChange([ch('한', 1)]), true);      // 한글 조합 중 글자가 바뀜
  assert.equal(isTypingChange([ch('아가', 1)]), true);    // 받침이 다음 글자로 넘어감
  assert.equal(isTypingChange([ch('()')]), true);         // 괄호 자동 닫기
  assert.equal(isTypingChange([ch('😀')]), true);         // 서로게이트 쌍 (길이 2)
  assert.equal(isTypingChange([ch('\n')]), true);         // Enter
  assert.equal(isTypingChange([ch('\r\n    ')]), true);   // Enter + 자동 들여쓰기
  assert.equal(isTypingChange([ch('', 1)]), true);        // Backspace / Delete
  assert.equal(isTypingChange([ch('    ')]), true);        // Tab (스페이스 4칸, 탭 크기 4)
  assert.equal(isTypingChange([ch('\t')]), true);         // Tab (탭 문자)
  assert.equal(isTypingChange([ch('', 4)]), true);        // 들여쓰기 위 Backspace / Shift+Tab (탭 4칸)
  assert.equal(isTypingChange([ch('x', 5)]), true);       // 선택 영역을 덮어쓰며 입력
});

test('멀티 커서: 모든 변화가 키 한 번 크기여야 한다', () => {
  assert.equal(isTypingChange([ch('a'), ch('a'), ch('a')]), true);
  assert.equal(isTypingChange([ch('a'), ch('aaaaaaaa')]), false);
});

test('붙여넣기·자동완성·포맷·여러 글자 삭제는 키 입력이 아니다', () => {
  assert.equal(isTypingChange([]), false);
  assert.equal(isTypingChange([ch('hello world')]), false);
  assert.equal(isTypingChange([ch('function foo() {}')]), false);
  assert.equal(isTypingChange([ch('line1\nline2')]), false);
  assert.equal(isTypingChange([ch('\n\n')]), false);
  assert.equal(isTypingChange([ch('', 12)]), false);   // 단어/줄 삭제, 자르기
  assert.equal(isTypingChange([ch('', 0)]), false);    // 아무것도 안 바뀜
});

test('Tab: 탭 크기에 맞춰 판단한다 (스페이스 N칸 입력, 들여쓰기 Backspace/Shift+Tab)', () => {
  assert.equal(isTypingChange([ch('  ')], 2), true);
  assert.equal(isTypingChange([ch('    ')], 2), false);          // 탭 크기 2인데 4칸은 Tab이 아니다
  assert.equal(isTypingChange([ch('        ')], 8), true);      // 탭 크기 8
  assert.equal(isTypingChange([ch('        ')], 4), false);
  assert.equal(isTypingChange([ch('', 2)], 2), true);
  assert.equal(isTypingChange([ch('', 3)], 2), false);
  assert.equal(isTypingChange([ch('', 8)], 8), true);
  assert.equal(isTypingChange([ch('    '), ch('    '), ch('    ')]), true); // 여러 줄 선택 후 Tab
  assert.equal(isTypingChange([ch('    ', 4)]), true);                    // 선택 영역을 Tab으로 덮어씀
});

test('공백이 아닌 3~4글자 입력은 여전히 키 입력이 아니다', () => {
  assert.equal(isTypingChange([ch('abcd')]), false);
  assert.equal(isTypingChange([ch('foo')]), false);
  assert.equal(isTypingChange([ch('  a ')]), false);
});

test('탭 크기가 이상해도(0, NaN, 큰 값) 안전하다', () => {
  assert.equal(isTypingChange([ch('a')], 0), true);
  assert.equal(isTypingChange([ch('    ')], Number.NaN), true);
  assert.equal(isTypingChange([ch(' '.repeat(40))], 1000), false);
});
