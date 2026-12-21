import { randomBytes } from 'crypto';
import * as vscode from 'vscode';
import { Beat } from './player';
import { Strings } from './strings';
import { buildViewHtml } from './viewHtml';

export type AudioState = 'unknown' | 'running' | 'suspended' | 'closed';

export interface ViewStatus {
  enabled: boolean;
  locked: boolean;
  bpm: number;
  scoreName?: string;
  step?: number;
  total?: number;
}

/**
 * 소리는 사이드바(탐색기) 아래 작은 웹 뷰 패널이 낸다. VS Code 확장 호스트(Node)에는 오디오 API가 없어서
 * 브라우저의 Web Audio를 쓸 수 있는 웹 뷰가 가장 이식성이 좋은 방법이기 때문이다.
 * retainContextWhenHidden 덕분에 패널이 가려져 있어도(다른 사이드바 탭, 접힘) 소리는 계속 난다.
 */
export class AudioViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  static readonly viewType = 'canonTyping.audio';

  private view: vscode.WebviewView | undefined;
  private ready = false;
  private audioState: AudioState = 'unknown';
  private readonly listeners: ((state: AudioState) => void)[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly getStrings: () => Strings,
    private readonly onCommand: (id: string) => void,
    private readonly onReady: () => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    this.audioState = 'unknown';
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    view.webview.html = this.html(view.webview, media);

    view.webview.onDidReceiveMessage((m: { type: string; state?: AudioState; id?: string }) => {
      switch (m.type) {
        case 'ready':
          this.ready = true;
          this.setAudioState(m.state ?? 'unknown');
          this.onReady();
          break;
        case 'state':
          this.setAudioState(m.state ?? 'unknown');
          break;
        case 'command':
          if (m.id) this.onCommand(m.id);
          break;
      }
    });
    view.onDidDispose(() => {
      if (this.view === view) {
        this.view = undefined;
        this.ready = false;
        this.setAudioState('unknown');
      }
    });
  }

  /** 웹 뷰가 떠 있고 소리를 낼 수 있는 상태인가 */
  canSound(): boolean {
    return this.ready && this.audioState === 'running';
  }

  isReady(): boolean { return this.ready; }

  getAudioState(): AudioState { return this.audioState; }

  onAudioState(listener: (state: AudioState) => void): void {
    this.listeners.push(listener);
  }

  /** 패널을 보이게 한다 (처음 한 번 열어 두어야 소리가 난다) */
  reveal(preserveFocus: boolean): void {
    this.view?.show(preserveFocus);
  }

  sendConfig(extra: { enabled: boolean; volume: number; scoreName: string }): void {
    this.post({ type: 'config', strings: this.getStrings(), ...extra });
  }

  prewarm(notes: number[]): void {
    this.post({ type: 'prewarm', notes });
  }

  play(beat: Beat, locked: boolean, bpm: number): void {
    if (!this.ready) return;
    void this.view?.webview.postMessage({
      type: 'play', notes: beat.notes, gains: beat.gains, step: beat.step, total: beat.total, locked, bpm,
    });
  }

  status(s: ViewStatus): void {
    this.post({ type: 'status', ...s });
  }

  /** 소리가 막혀 있을 때 웹 뷰에게 다시 허용을 시도하게 한다 (타자 입력 직후라 브라우저가 허용해 줄 수 있다) */
  wake(): void {
    if (this.ready) void this.view?.webview.postMessage({ type: 'wake' });
  }

  stop(): void {
    if (this.ready) void this.view?.webview.postMessage({ type: 'stop' });
  }

  dispose(): void {
    this.view = undefined;
  }

  /** 웹 뷰가 아직 없으면 버린다. 준비되는 순간 onReady가 최신 상태를 통째로 다시 보낸다. */
  private post(message: unknown): void {
    if (this.view && this.ready) void this.view.webview.postMessage(message);
  }

  private setAudioState(state: AudioState): void {
    if (state === this.audioState) return;
    this.audioState = state;
    for (const l of this.listeners) l(state);
  }

  private html(webview: vscode.Webview, media: vscode.Uri): string {
    const nonce = randomBytes(16).toString('hex');
    const uri = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(media, file));
    return buildViewHtml(nonce, uri('piano.js').toString(), uri('webview.js').toString());
  }
}
