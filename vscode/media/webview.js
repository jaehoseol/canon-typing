/* Canon Typing 사이드바 패널: 소리 재생(Web Audio)과 간단한 상태 표시. 확장 호스트와는 postMessage로만 통신한다. */
(function () {
  'use strict';
  var vscode = acquireVsCodeApi();
  var $ = function (id) { return document.getElementById(id); };

  var S = {}; // 표시 문구 (확장 호스트가 보내 준다)
  var state = { enabled: true, scoreName: '', step: 0, total: 0, locked: false, bpm: 80, prepDone: 0, prepTotal: 0 };

  var ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  var engine = new CanonPiano.PianoEngine(ctx);
  var prewarmToken = 0;

  function fmt(text, vars) {
    return String(text || '').replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] !== undefined ? vars[k] : ''; });
  }

  function reportState() {
    vscode.postMessage({ type: 'state', state: ctx.state, sampleRate: ctx.sampleRate });
    render();
  }
  ctx.onstatechange = reportState;

  function resume() {
    if (ctx.state !== 'running') {
      ctx.resume().then(reportState, reportState);
    }
  }

  // 메시지 큐 양보용: setTimeout은 숨은 뷰에서 1초씩 늦춰지지만 MessageChannel은 영향이 없다.
  function yieldNow() {
    return new Promise(function (resolve) {
      var ch = new MessageChannel();
      ch.port1.onmessage = function () { resolve(); };
      ch.port2.postMessage(0);
    });
  }

  function render() {
    $('title').textContent = S.title || '';
    $('toggle').textContent = state.enabled ? S.disable : S.enable;
    $('state').textContent = state.enabled ? S.on : S.off;
    $('state').className = 'badge ' + (state.enabled ? 'on' : 'off');
    $('score').textContent = state.scoreName;
    var mode = state.locked ? fmt(S.modeAuto, { bpm: Math.round(state.bpm) }) : S.modeKey;
    $('status').textContent = state.total > 0 && state.step > 0
      ? S.step + ' ' + state.step + ' / ' + state.total + ' · ' + mode
      : S.readyHint;
    $('progress').textContent = state.prepTotal > 0 && state.prepDone < state.prepTotal
      ? fmt(S.preparing, { done: state.prepDone, total: state.prepTotal }) : '';
    var blocked = ctx.state !== 'running';
    $('needsound').hidden = !blocked;
    $('needtext').textContent = S.needSound || '';
    $('enablesound').textContent = S.enableSound || '';
  }

  function onPrewarm(notes) {
    var token = ++prewarmToken;
    state.prepDone = 0;
    state.prepTotal = notes.length;
    render();
    engine.prewarm(notes, function (done, total) {
      state.prepDone = done;
      state.prepTotal = total;
      if (done === total || done % 4 === 0) render();
    }, yieldNow, function () { return token !== prewarmToken; }).then(function (finished) {
      if (finished) {
        state.prepDone = state.prepTotal;
        render();
        vscode.postMessage({ type: 'prewarmed' });
      }
    });
  }

  window.addEventListener('message', function (event) {
    var m = event.data;
    switch (m.type) {
      case 'config':
        S = m.strings || S;
        if (m.volume !== undefined) engine.setVolume(m.volume);
        if (m.enabled !== undefined) state.enabled = m.enabled;
        if (m.scoreName !== undefined) state.scoreName = m.scoreName;
        render();
        break;
      case 'prewarm':
        onPrewarm(m.notes || []);
        break;
      case 'play':
        resume();
        engine.play(m.notes, m.gains);
        state.step = m.step;
        state.total = m.total;
        state.locked = !!m.locked;
        state.bpm = m.bpm || state.bpm;
        render();
        break;
      case 'status':
        state.enabled = m.enabled;
        state.locked = !!m.locked;
        state.bpm = m.bpm || state.bpm;
        if (m.scoreName !== undefined) state.scoreName = m.scoreName;
        if (m.step !== undefined) state.step = m.step;
        if (m.total !== undefined) state.total = m.total;
        render();
        break;
      case 'stop':
        engine.stopAll();
        break;
      case 'wake': // 확장이 "타자를 치고 있으니 소리 허용을 다시 시도해 보라"고 알린다
        resume();
        break;
    }
  });

  $('enablesound').addEventListener('click', resume);
  $('toggle').addEventListener('click', function () {
    resume();
    vscode.postMessage({ type: 'command', id: 'toggle' });
  });
  document.addEventListener('pointerdown', resume, true);
  document.addEventListener('keydown', resume, true);

  render();
  vscode.postMessage({ type: 'ready', state: ctx.state, sampleRate: ctx.sampleRate });
  if (ctx.state !== 'running') resume();
})();
