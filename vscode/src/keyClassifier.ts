/** vscode.TextDocumentContentChangeEvent 중 판단에 필요한 부분만 (vscode 모듈에 의존하지 않기 위해) */
export interface ChangeLike {
  readonly text: string;
  readonly rangeLength: number;
}

const ENTER_WITH_INDENT = /^\r?\n[ \t]*$/;

/**
 * VS Code는 "키가 눌렸다"는 이벤트를 확장에 주지 않는다. 대신 문서가 어떻게 바뀌었는지를 보고
 * 사람이 키를 한 번 친 것으로 보이는 변화만 골라낸다.
 *
 *  - 글자 1~2개 입력 (한글 조합 중 바뀌는 글자, 괄호 자동 닫기 "()" 포함)
 *  - Enter (자동 들여쓰기 포함)
 *  - Backspace/Delete 한 글자
 *  - 멀티 커서면 모든 변화가 위 조건을 만족해야 한다
 * 붙여넣기, 자동완성/코파일럿 수락, 포맷터, 찾아 바꾸기처럼 한 번에 많이 바뀌는 변화는 키 입력이 아니므로 제외한다.
 */
export function isTypingChange(changes: readonly ChangeLike[]): boolean {
  if (changes.length === 0) return false;
  return changes.every(isSingleKeyChange);
}

function isSingleKeyChange(c: ChangeLike): boolean {
  if (c.text.length === 0) return c.rangeLength === 1; // Backspace / Delete
  if (ENTER_WITH_INDENT.test(c.text)) return true;
  return c.text.length <= 2 && !c.text.includes('\n');
}
