/** 사이드바 웹 뷰의 HTML. vscode 모듈에 의존하지 않아 브라우저 점검 스크립트(dev-tools)도 같은 HTML을 쓴다. */
export function buildViewHtml(nonce: string, pianoSrc: string, webviewSrc: string): string {
  return /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  body { padding: 4px 12px 10px; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); }
  .head { display: flex; align-items: center; gap: 8px; justify-content: space-between; margin: 6px 0; }
  #title { font-weight: 600; }
  .badge { padding: 0 6px; border-radius: 8px; font-size: 11px; }
  .badge.on { background: var(--vscode-charts-green, #3a3); color: #fff; }
  .badge.off { background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  #score, #progress { color: var(--vscode-descriptionForeground); margin: 2px 0; }
  #status { margin: 4px 0; }
  button { color: var(--vscode-button-foreground); background: var(--vscode-button-background); border: 0; padding: 4px 10px; cursor: pointer; border-radius: 2px; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  #needsound { margin-top: 8px; padding: 8px; border: 1px solid var(--vscode-inputValidation-warningBorder, #b89500); border-radius: 3px; }
  #needsound p { margin: 0 0 6px; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
  <div class="head"><span id="title"></span><span><span id="state" class="badge"></span> <button id="toggle"></button></span></div>
  <div id="score"></div>
  <div id="status"></div>
  <div id="progress"></div>
  <div id="needsound" hidden><p id="needtext"></p><button id="enablesound"></button></div>
  <script nonce="${nonce}" src="${pianoSrc}"></script>
  <script nonce="${nonce}" src="${webviewSrc}"></script>
</body>
</html>`;
}
