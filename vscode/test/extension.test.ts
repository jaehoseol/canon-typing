/*
 * extension.ts / audioView.ts 의 연결 로직 테스트. 진짜 VS Code가 없으므로 `vscode` 모듈을 가짜로 끼워 넣는다.
 * 가짜는 "우리가 쓰는 API가 문서대로 동작한다"는 가정을 담고 있어서, 그 가정 자체(VS Code의 실제 동작)는 검증하지 못한다.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { createCanonInD } from '../src/score/canonInD';

type Msg = { type: string; [k: string]: unknown };
interface Change { text: string; rangeLength: number }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const canon = createCanonInD();
const midiBytes = readFileSync(join(__dirname, '../../test/fixtures/java.mid'));

// ---------- 가짜 vscode ----------
const config: Record<string, unknown> = {};
const docHandlers: ((e: unknown) => void)[] = [];
const cfgHandlers: ((e: { affectsConfiguration(s: string): boolean }) => void)[] = [];
const commands = new Map<string, (...a: unknown[]) => unknown>();
const posted: Msg[] = [];
const infos: string[] = [];
const statusTexts: string[] = [];
let receive: ((m: Msg) => void) | undefined;
let provider: { resolveWebviewView(v: unknown): void } | undefined;
let registerOptions: unknown;
let openDialogResult: unknown[] | undefined;
const docA = { uri: { scheme: 'file' } };
const docB = { uri: { scheme: 'file' } };
const docOut = { uri: { scheme: 'output' } };
let active: { document: unknown; options?: { tabSize?: unknown } } | undefined = { document: docA };

const fakeVscode = {
  env: { language: 'en' },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ConfigurationTarget: { Global: 1 },
  Uri: {
    joinPath: (b: { path: string }, ...p: string[]) => ({ path: [b.path, ...p].join('/'), toString() { return this.path; } }),
    parse: (s: string) => ({ path: s, toString: () => s }),
  },
  workspace: {
    getConfiguration: (section: string) => ({
      get: (key: string, def: unknown) => (`${section}.${key}` in config ? config[`${section}.${key}`] : def),
      update: async (key: string, value: unknown) => {
        config[`${section}.${key}`] = value;
        for (const h of cfgHandlers) h({ affectsConfiguration: (s: string) => `${section}.${key}`.startsWith(s) });
      },
    }),
    onDidChangeTextDocument: (h: (e: unknown) => void) => { docHandlers.push(h); return { dispose() { /* */ } }; },
    onDidChangeConfiguration: (h: never) => { cfgHandlers.push(h); return { dispose() { /* */ } }; },
    fs: { readFile: async () => new Uint8Array(midiBytes) },
  },
  window: {
    get activeTextEditor() { return active; },
    createStatusBarItem: () => ({
      set text(v: string) { statusTexts.push(v); },
      tooltip: '', command: '', show() { /* */ }, dispose() { /* */ },
    }),
    registerWebviewViewProvider: (_id: string, p: never, opts: unknown) => { provider = p; registerOptions = opts; return { dispose() { /* */ } }; },
    showInformationMessage: (m: string) => { infos.push(m); return Promise.resolve(undefined); },
    showErrorMessage: (m: string) => { infos.push('ERR:' + m); return Promise.resolve(undefined); },
    setStatusBarMessage: () => ({ dispose() { /* */ } }),
    showOpenDialog: async () => openDialogResult,
    showInputBox: async () => undefined,
  },
  commands: {
    registerCommand: (id: string, fn: never) => { commands.set(id, fn); return { dispose() { /* */ } }; },
    executeCommand: async (id: string, ...a: unknown[]) => commands.get(id)?.(...a),
  },
};

const M = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const originalLoad = M._load;
M._load = function (request: string, ...rest: unknown[]) {
  return request === 'vscode' ? fakeVscode : originalLoad.call(this, request, ...rest);
};

const globalState = new Map<string, unknown>();
const context = {
  subscriptions: [] as { dispose(): void }[],
  extensionUri: { path: '/ext', toString: () => '/ext' },
  globalState: { get: (k: string) => globalState.get(k), update: async (k: string, v: unknown) => { globalState.set(k, v); } },
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ext = require('../src/extension') as { activate(c: unknown): void };

// ---------- 도우미 ----------
function openView(state: 'running' | 'suspended' = 'running'): void {
  const webview = {
    options: {}, html: '', cspSource: 'csp',
    onDidReceiveMessage: (h: (m: Msg) => void) => { receive = h; return { dispose() { /* */ } }; },
    postMessage: async (m: Msg) => { posted.push(m); return true; },
    asWebviewUri: (u: unknown) => u,
  };
  provider!.resolveWebviewView({ webview, onDidDispose: () => ({ dispose() { /* */ } }), show: () => undefined });
  assert.match(webview.html, /Content-Security-Policy/);
  assert.match(webview.html, /piano\.js/);
  receive!({ type: 'ready', state });
}

function type(changes: Change[] = [{ text: 'a', rangeLength: 0 }], doc: unknown = docA, reason?: number): void {
  for (const h of docHandlers) h({ document: doc, contentChanges: changes, reason });
}

const plays = () => posted.filter((m) => m.type === 'play');
const notesOf = (m: Msg) => (m.notes as number[]);

before(() => { ext.activate(context); });
after(() => { for (const s of context.subscriptions) s.dispose(); M._load = originalLoad; });
beforeEach(async () => {
  posted.length = 0; infos.length = 0;
  active = { document: docA };
  config['canonTyping.enabled'] = true;
  config['canonTyping.autoTempo.enabled'] = false;
  await commands.get('canonTyping.useBuiltIn')!();
  await commands.get('canonTyping.restart')!();
  await sleep(30); // 직전 테스트의 키 입력과 20ms 중복 제거 창이 겹치지 않게
  posted.length = 0;
});

// ---------- 테스트 ----------
test('등록: 웹 뷰는 가려져도 유지되고(retainContextWhenHidden), 모든 명령이 등록된다', () => {
  assert.deepEqual(registerOptions, { webviewOptions: { retainContextWhenHidden: true } });
  for (const c of ['toggle', 'toggleAutoTempo', 'autoTempoSettings', 'restart', 'playTestSound', 'loadMidi', 'useBuiltIn', 'openPanel']) {
    assert.ok(commands.has(`canonTyping.${c}`), c);
  }
  assert.equal(docHandlers.length, 1);
});

test('웹 뷰가 아직 없으면: 곡을 넘기지 않고 안내를 한 번만 보여 준다', async () => {
  type(); await sleep(30); type(); await sleep(30); type();
  assert.equal(plays().length, 0);
  assert.equal(infos.filter((m) => m.includes('Canon Typing" panel')).length, 1);
});

test('웹 뷰가 준비되면 상태·음색 목록을 보내고, 키 한 번에 한 박자씩 악보 순서대로 연주한다', async () => {
  openView();
  assert.ok(posted.some((m) => m.type === 'config'));
  const pre = posted.find((m) => m.type === 'prewarm')!;
  assert.deepEqual(pre.notes, [...new Set(canon.steps.flat())].sort((a, b) => a - b));

  posted.length = 0;
  for (let i = 0; i < 4; i++) { type(); await sleep(30); }
  const p = plays();
  assert.equal(p.length, 4);
  p.forEach((m, i) => {
    assert.equal(m.step, i + 1);
    assert.equal(m.total, 65);
    assert.deepEqual(notesOf(m), [...canon.steps[i]]);
    assert.equal((m.gains as number[]).length, canon.steps[i].length);
  });
  assert.equal(p[0].locked, false);
});

test('같은 키가 여러 이벤트로 들어와도(20ms 이내) 한 박자로 센다', async () => {
  openView();
  posted.length = 0;
  type(); type(); type();
  assert.equal(plays().length, 1);
});

test('키 입력이 아닌 변화는 무시한다: 붙여넣기·undo/redo·다른 문서·출력 창', async () => {
  openView();
  posted.length = 0;
  type([{ text: 'hello world, pasted text', rangeLength: 0 }]); await sleep(30);
  type([{ text: 'a', rangeLength: 0 }], docA, 1); await sleep(30);   // undo
  type([{ text: 'a', rangeLength: 0 }], docB); await sleep(30);      // 활성 에디터가 아닌 문서
  active = { document: docOut };
  type([{ text: 'a', rangeLength: 0 }], docOut); await sleep(30);    // 출력 창
  active = undefined;
  type(); await sleep(30);                                           // 열린 에디터 없음
  assert.equal(plays().length, 0);
  active = { document: docA };
  type(); // 정상 입력은 소리가 난다
  assert.equal(plays().length, 1);
});

test('Enter·Backspace·한글 조합·괄호 자동 닫기도 한 박자', async () => {
  openView();
  posted.length = 0;
  for (const c of [
    [{ text: '\n    ', rangeLength: 0 }], [{ text: '', rangeLength: 1 }],
    [{ text: '한', rangeLength: 1 }], [{ text: '()', rangeLength: 0 }],
  ]) { type(c); await sleep(30); }
  assert.equal(plays().length, 4);
});

test('끄면 소리가 나지 않고, 다시 켜면 이어서 연주한다 (곡은 처음으로 안 돌아간다)', async () => {
  openView();
  type(); await sleep(30);
  await commands.get('canonTyping.toggle')!();
  assert.equal(config['canonTyping.enabled'], false);
  posted.length = 0;
  type(); await sleep(30);
  assert.equal(plays().length, 0);
  await commands.get('canonTyping.toggle')!();
  posted.length = 0;
  type();
  assert.equal(plays()[0].step, 2);
});

test('브라우저가 소리를 막은 상태(suspended)면: 먼저 웹 뷰에 허용 재시도를 시키고, 안 풀리면 곡을 넘기지 않고 "소리 켜기" 안내', async () => {
  openView('suspended');
  posted.length = 0;
  type(); await sleep(30); type();
  assert.equal(plays().length, 0);
  assert.ok(posted.some((m) => m.type === 'wake'), '타자를 치면 웹 뷰에 wake를 보낸다');
  assert.equal(infos.filter((m) => m.includes('Enable sound')).length, 0, '처음 잠깐은 안내를 미룬다');
  await sleep(1600);
  type(); await sleep(30); type();
  assert.equal(plays().length, 0);
  assert.equal(infos.filter((m) => m.includes('Enable sound')).length, 1, '그래도 안 풀리면 안내는 한 번만');
  receive!({ type: 'state', state: 'running' });
  await sleep(30);
  type();
  assert.equal(plays().length, 1);
  assert.equal(plays()[0].step, 1, '막혀 있던 동안에는 박자가 소모되지 않았다');
});

test('오토 템포: 빠르게 치면 잠기고, 이후에는 키를 치지 않아도 BPM 간격으로 이어서 연주한다', async () => {
  openView();
  await fakeVscode.workspace.getConfiguration('canonTyping').update('autoTempo.enabled', true);
  await fakeVscode.workspace.getConfiguration('canonTyping').update('autoTempo.bpm', 240); // 250ms
  posted.length = 0;
  for (let i = 0; i < 4; i++) { type(); await sleep(30); } // 2초 창에 3개 넘게 → 잠금
  const typed = plays().length;
  assert.equal(typed, 3, '잠기는 3번째 키까지만 소리가 나고 4번째 키는 무시');
  await sleep(700);
  const auto = plays().slice(typed);
  assert.ok(auto.length >= 2 && auto.length <= 4, `metronome beats=${auto.length}`);
  assert.ok(auto.every((m) => m.locked === true && m.bpm === 240));
  assert.deepEqual(plays().map((m) => m.step), plays().map((_, i) => i + 1), '키→메트로놈으로 넘어가도 곡이 끊기지 않는다');
  await fakeVscode.workspace.getConfiguration('canonTyping').update('autoTempo.enabled', false);
  const n = plays().length;
  await sleep(400);
  assert.equal(plays().length, n, '오토 템포를 끄면 박자가 멈춘다');
});

test('MIDI 불러오기: 악보가 바뀌고 음색 목록을 다시 보낸다 / 내장 악보로 되돌리기', async () => {
  openView();
  openDialogResult = [{ path: '/songs/java.mid', toString: () => 'file:///songs/java.mid' }];
  posted.length = 0;
  await commands.get('canonTyping.loadMidi')!();
  assert.ok(infos.some((m) => m.includes('"java"') && m.includes('5 beats')), infos.join('|'));
  assert.deepEqual(posted.find((m) => m.type === 'prewarm')!.notes, [60, 62, 64, 65, 67, 69, 71, 72, 74, 77]);
  assert.equal(globalState.get('canonTyping.midiUri'), 'file:///songs/java.mid');
  posted.length = 0;
  type(); await sleep(30); type();
  assert.deepEqual(plays().map(notesOf), [[60], [62, 65, 69]]);
  assert.equal(plays()[0].total, 5);

  await commands.get('canonTyping.useBuiltIn')!();
  assert.equal(globalState.get('canonTyping.midiUri'), undefined);
  posted.length = 0;
  await sleep(30); type();
  assert.equal(plays()[0].total, 65);
});

test('MIDI가 아닌 파일을 고르면 오류를 알리고 악보는 그대로', async () => {
  openView();
  fakeVscode.workspace.fs.readFile = async () => new Uint8Array([1, 2, 3, 4, 5, 6]);
  openDialogResult = [{ path: '/x/bad.mid', toString: () => 'file:///x/bad.mid' }];
  await commands.get('canonTyping.loadMidi')!();
  fakeVscode.workspace.fs.readFile = async () => new Uint8Array(midiBytes);
  assert.ok(infos.some((m) => m.startsWith('ERR:') && m.includes('Not a valid MIDI file: bad.mid')));
  posted.length = 0;
  type();
  assert.equal(plays()[0].total, 65);
});

test('테스트 소리 명령은 곡의 진행을 건드리지 않는다', async () => {
  openView();
  posted.length = 0;
  await commands.get('canonTyping.playTestSound')!();
  assert.deepEqual(notesOf(plays()[0]), [50, 62, 66, 69]); // D3 D4 F#4 A4
  posted.length = 0;
  type();
  assert.equal(plays()[0].step, 1);
});

test('웹 뷰의 켜기/끄기 버튼은 확장의 toggle 명령을 실행한다', async () => {
  openView();
  receive!({ type: 'command', id: 'toggle' });
  await sleep(10);
  assert.equal(config['canonTyping.enabled'], false);
});

test('wake로 소리가 풀리면(자동 허용) 안내 없이 바로 연주한다', async () => {
  openView('suspended');
  posted.length = 0;
  type(); await sleep(30);
  assert.ok(posted.some((m) => m.type === 'wake'));
  receive!({ type: 'state', state: 'running' }); // 웹 뷰가 resume()에 성공했다고 알림
  await sleep(30);
  type();
  assert.equal(plays().length, 1);
  assert.equal(plays()[0].step, 1);
  assert.equal(infos.filter((m) => m.includes('Enable sound')).length, 0);
});

test('Tab/들여쓰기 Backspace는 활성 에디터의 탭 크기에 맞춰 한 박자로 센다', async () => {
  openView();
  posted.length = 0;
  active = { document: docA, options: { tabSize: 4 } };
  type([{ text: '    ', rangeLength: 0 }]); await sleep(30);   // Tab
  type([{ text: '', rangeLength: 4 }]); await sleep(30);       // 들여쓰기 위 Backspace
  assert.equal(plays().length, 2);

  active = { document: docA, options: { tabSize: 2 } };        // 탭 크기 2: 스페이스 4칸 삽입은 Tab이 아니다
  type([{ text: '    ', rangeLength: 0 }]); await sleep(30);
  assert.equal(plays().length, 2);

  active = { document: docA, options: { tabSize: 'auto' } };   // 숫자가 아니면 기본 4
  type([{ text: '    ', rangeLength: 0 }]);
  assert.equal(plays().length, 3);
});
