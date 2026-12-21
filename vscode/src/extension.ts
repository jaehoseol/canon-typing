import * as vscode from 'vscode';
import { gains } from './audio/gains';
import { AudioViewProvider } from './audioView';
import { isTypingChange } from './keyClassifier';
import { CanonPlayer } from './player';
import { createCanonInD } from './score/canonInD';
import { parseMidiScore } from './score/midi';
import { distinctNotes, Score } from './score/score';
import { parseNotes } from './score/noteName';
import { fmt, stringsFor } from './strings';
import { TempoLock } from './tempoLock';

const KEY_DEDUP_MS = 20; // 같은 키 입력이 여러 이벤트로 들어와도 한 번으로 센다
const WAKE_GRACE_MS = 1500; // 소리가 막혀 있어도 이 시간 동안은 자동 허용을 기다리며 안내를 미룬다
const WAKE_THROTTLE_MS = 250;
const MIDI_KEY = 'canonTyping.midiUri';

export function activate(context: vscode.ExtensionContext): void {
  const S = () => stringsFor(vscode.env.language);
  const cfg = () => vscode.workspace.getConfiguration('canonTyping');
  const isEnabled = () => cfg().get<boolean>('enabled', true);

  const builtIn = createCanonInD();
  const player = new CanonPlayer(builtIn);
  const tempo = new TempoLock(() => playBeat());
  let lastKeyAt = -Infinity;
  let hinted = false;
  let lastStep = 0;
  let firstBlockedAt = 0;
  let lastWakeAt = -Infinity;

  const audio = new AudioViewProvider(
    context.extensionUri,
    S,
    (id) => { if (id === 'toggle') void vscode.commands.executeCommand('canonTyping.toggle'); },
    () => sendViewState(true),
  );

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'canonTyping.toggle';
  statusBar.show();

  // ---------- 상태 표시 ----------
  function updateStatusBar(): void {
    const total = player.getScore().steps.length;
    if (!isEnabled()) {
      statusBar.text = '$(mute) Canon';
    } else {
      const mode = tempo.isLocked() ? ` ♪${Math.round(tempo.getBpm())}` : '';
      statusBar.text = `$(unmute) Canon ${lastStep}/${total}${mode}`;
    }
    statusBar.tooltip = S().statusTooltip;
  }

  function sendViewState(withPrewarm: boolean): void {
    const score = player.getScore();
    audio.sendConfig({ enabled: isEnabled(), volume: cfg().get<number>('volume', 1), scoreName: score.name });
    audio.status({
      enabled: isEnabled(), locked: tempo.isLocked(), bpm: tempo.getBpm(),
      scoreName: score.name, step: lastStep, total: score.steps.length,
    });
    if (withPrewarm) audio.prewarm(distinctNotes(score));
  }

  function applyConfig(): void {
    const c = cfg();
    tempo.setEnabled(c.get<boolean>('autoTempo.enabled', false));
    tempo.setThreshold(c.get<number>('autoTempo.keysPerSecond', 1));
    tempo.setBpm(c.get<number>('autoTempo.bpm', 80));
    if (!isEnabled()) tempo.setEnabled(false);
    sendViewState(false);
    updateStatusBar();
  }

  // ---------- 연주 ----------
  /** 소리를 낼 수 없는 상태면 한 번만 안내한다 (곡은 넘기지 않는다 — 안 들리는 박자를 흘려보내지 않으려고) */
  function hintAudio(): void {
    if (hinted) return;
    hinted = true;
    const s = S();
    if (!audio.isReady()) {
      void vscode.window.showInformationMessage(s.hintOpenPanel, s.openPanel).then((pick) => {
        if (pick === s.openPanel) void vscode.commands.executeCommand('canonTyping.openPanel');
      });
    } else {
      void vscode.window.showInformationMessage(s.hintEnableSound);
    }
  }

  /**
   * 소리가 막혀 있으면(VS Code를 켠 직후에는 보통 그렇다) 웹 뷰에게 허용을 다시 시도하게 한다.
   * 타자를 치는 중이라 브라우저가 허용해 줄 수 있다. 잠깐 기다려도 안 풀릴 때만 사용자에게 안내한다.
   */
  function whenBlocked(): void {
    const now = performance.now();
    if (audio.isReady()) {
      if (now - lastWakeAt >= WAKE_THROTTLE_MS) { lastWakeAt = now; audio.wake(); }
      if (firstBlockedAt === 0) firstBlockedAt = now;
      if (now - firstBlockedAt < WAKE_GRACE_MS) return;
    }
    hintAudio();
  }

  function playBeat(): void {
    if (!isEnabled()) return;
    if (!audio.canSound()) { whenBlocked(); return; }
    const beat = player.next();
    lastStep = beat.step;
    audio.play(beat, tempo.isLocked(), tempo.getBpm());
    updateStatusBar();
  }

  function onKey(): void {
    const now = performance.now();
    if (now - lastKeyAt < KEY_DEDUP_MS) return;
    lastKeyAt = now;
    if (!isEnabled()) return;
    if (tempo.onKey()) playBeat();
  }

  audio.onAudioState((state) => {
    if (state === 'running') { hinted = false; firstBlockedAt = 0; }
    updateStatusBar();
  });

  // ---------- 키 입력 감지 ----------
  // VS Code는 확장에 "키가 눌렸다"는 이벤트를 주지 않으므로, 활성 에디터의 문서가 키 한 번만큼 바뀐 것을 키 입력으로 본다.
  context.subscriptions.push(vscode.workspace.onDidChangeTextDocument((e) => {
    if (!isEnabled()) return;
    if (e.reason !== undefined) return; // undo / redo
    if (e.contentChanges.length === 0) return;
    if (e.document.uri.scheme === 'output') return;
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== e.document) return;
    const tabSize = editor.options?.tabSize;
    if (!isTypingChange(e.contentChanges, typeof tabSize === 'number' ? tabSize : 4)) return;
    onKey();
  }));

  // ---------- 악보 ----------
  async function loadScoreFrom(uri: vscode.Uri): Promise<Score> {
    const name = uri.path.split('/').pop() ?? 'score.mid';
    const bytes = await vscode.workspace.fs.readFile(uri);
    return parseMidiScore(bytes, name);
  }

  function useScore(score: Score): void {
    player.setScore(score);
    lastStep = 0;
    sendViewState(true);
    updateStatusBar();
  }

  const saved = context.globalState.get<string>(MIDI_KEY);
  if (saved) {
    loadScoreFrom(vscode.Uri.parse(saved)).then(useScore, () => { void context.globalState.update(MIDI_KEY, undefined); });
  }

  // ---------- 명령 ----------
  const flash = (text: string) => vscode.window.setStatusBarMessage(text, 2500);
  const reg = (id: string, fn: () => unknown) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));

  reg('canonTyping.toggle', async () => {
    const next = !isEnabled();
    await cfg().update('enabled', next, vscode.ConfigurationTarget.Global);
    flash(next ? S().canonOn : S().canonOff);
  });

  reg('canonTyping.toggleAutoTempo', async () => {
    const next = !cfg().get<boolean>('autoTempo.enabled', false);
    await cfg().update('autoTempo.enabled', next, vscode.ConfigurationTarget.Global);
    flash(next ? S().autoTempoOn : S().autoTempoOff);
  });

  reg('canonTyping.autoTempoSettings', async () => {
    const s = S();
    const ask = async (prompt: string, current: number, min: number, max: number): Promise<number | undefined> => {
      const text = await vscode.window.showInputBox({
        prompt: fmt(prompt, { min, max }),
        value: String(current),
        validateInput: (v) => {
          const n = Number(v);
          return v.trim() !== '' && Number.isFinite(n) && n >= min && n <= max ? undefined : fmt(s.invalidNumber, { min, max });
        },
      });
      return text === undefined ? undefined : Number(text);
    };
    const keys = await ask(s.promptKeys, cfg().get<number>('autoTempo.keysPerSecond', 1), 0.2, 10);
    if (keys === undefined) return;
    const bpm = await ask(s.promptBpm, cfg().get<number>('autoTempo.bpm', 80), 30, 240);
    if (bpm === undefined) return;
    await cfg().update('autoTempo.keysPerSecond', keys, vscode.ConfigurationTarget.Global);
    await cfg().update('autoTempo.bpm', bpm, vscode.ConfigurationTarget.Global);
  });

  reg('canonTyping.restart', () => {
    player.restart();
    lastStep = 0;
    sendViewState(false);
    updateStatusBar();
    flash(S().restarted);
  });

  reg('canonTyping.playTestSound', () => {
    if (!audio.canSound()) { audio.wake(); hinted = false; hintAudio(); return; }
    const notes = parseNotes('D3 D4 F#4 A4');
    audio.play({ notes, gains: gains(notes), step: lastStep, total: player.getScore().steps.length }, false, tempo.getBpm());
  });

  reg('canonTyping.loadMidi', async () => {
    const s = S();
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { MIDI: ['mid', 'midi'] },
    });
    if (!picked || picked.length === 0) return;
    try {
      const score = await loadScoreFrom(picked[0]);
      useScore(score);
      await context.globalState.update(MIDI_KEY, picked[0].toString());
      void vscode.window.showInformationMessage(fmt(s.midiLoaded, { name: score.name, steps: score.steps.length }));
    } catch (err) {
      void vscode.window.showErrorMessage(fmt(s.midiFailed, { error: err instanceof Error ? err.message : String(err) }));
    }
  });

  reg('canonTyping.useBuiltIn', async () => {
    useScore(builtIn);
    await context.globalState.update(MIDI_KEY, undefined);
    flash(S().usingBuiltIn);
  });

  reg('canonTyping.openPanel', () => vscode.commands.executeCommand('canonTyping.audio.focus'));

  // ---------- 등록 ----------
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(AudioViewProvider.viewType, audio, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration('canonTyping')) applyConfig(); }),
    audio,
    statusBar,
    { dispose: () => tempo.dispose() },
  );

  applyConfig();
}

export function deactivate(): void {
  // 정리는 context.subscriptions가 한다
}
