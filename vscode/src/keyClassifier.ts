/** vscode.TextDocumentContentChangeEvent 중 판단에 필요한 부분만 (vscode 모듈에 의존하지 않기 위해) */
export interface ChangeLike {
  readonly text: string;
  readonly rangeLength: number;
}

const ENTER_WITH_INDENT = /^\r?\n[ \t]*$/;
const WHITESPACE_ONLY = /^[ \t]+$/;

/**
 * @param tabSize 에디터의 탭 크기. Tab 키는 스페이스를 탭 칸 수만큼(최대) 넣고, 들여쓰기 위의 Backspace/Shift+Tab은
 *                그만큼을 지우므로, 이 크기 이하의 공백 입력/삭제는 키 한 번으로 본다.
 */
export function isTypingChange(changes: readonly ChangeLike[], tabSize = 4): boolean {
  if (changes.length === 0) return false;
  const tab = Math.max(1, Math.min(16, Math.floor(tabSize) || 4));
  return changes.every((c) => isSingleKeyChange(c, tab));
}

function isSingleKeyChange(c: ChangeLike, tab: number): boolean {
  if (c.text.length === 0) return c.rangeLength >= 1 && c.rangeLength <= tab; // Backspace / Delete / Shift+Tab
  if (ENTER_WITH_INDENT.test(c.text)) return true;
  if (c.text.length <= tab && WHITESPACE_ONLY.test(c.text)) return true;       // Tab
  return c.text.length <= 2 && !c.text.includes('\n');
}
