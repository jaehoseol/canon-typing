/*
 * 웹 뷰(소리 재생 부분)를 실제 Chromium에서 점검한다. VS Code 없이 돌릴 수 있는 가장 가까운 확인이다.
 *   npm run compile && node dev-tools/browser-check.cjs [스크린샷.png]
 * Playwright가 필요하다 (이 저장소의 의존성이 아니므로 전역 설치본 또는 `npm i -D playwright`).
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');
const { buildViewHtml } = require('../out/src/viewHtml');
const { stringsFor } = require('../out/src/strings');

const root = path.resolve(__dirname, '..');
const media = path.join(root, 'media');
let failed = 0;
const check = (ok, msg, extra) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}${extra !== undefined ? '  → ' + extra : ''}`);
  if (!ok) failed++;
};

async function engineChecks(browser) {
  const page = await browser.newPage();
  await page.addScriptTag({ path: path.join(media, 'piano.js') });
  const r = await page.evaluate(async () => {
    const SR = 48000;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const power = (x, f, a, b) => {
      const w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0;
      for (let i = a; i < b; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; }
      return s1 * s1 + s2 * s2 - c * s1 * s2;
    };
    const render = async (setup, seconds = 3) => {
      const ctx = new OfflineAudioContext(1, SR * seconds, SR);
      const eng = new CanonPiano.PianoEngine(ctx);
      eng.setVolume(1);
      setup(eng);
      const buf = await ctx.startRendering();
      return { x: buf.getChannelData(0), eng };
    };
    const peak = (x) => { let p = 0, bad = 0; for (const v of x) { if (!Number.isFinite(v)) bad++; p = Math.max(p, Math.abs(v)); } return { p, bad }; };
    const out = {};

    // 1) 한 음: A4 = 440Hz 가 반음 아래·위보다 뚜렷하다
    let { x } = await render((e) => e.play([69], [0.5], 0));
    const a = Math.floor(0.1 * SR), b = Math.floor(1.1 * SR);
    out.single = { at: power(x, 440, a, b), lo: power(x, hz(68), a, b), hi: power(x, hz(70), a, b), ...peak(x) };

    // 2) 화음: D장조 3화음(D4 F#4 A4) 구성음이 인접 반음보다 강하다
    ({ x } = await render((e) => e.play([62, 66, 69], [0.4, 0.4, 0.4], 0)));
    out.chord = [62, 66, 69].map((m) => ({
      m, at: power(x, hz(m), a, b), lo: power(x, hz(m - 1), a, b), hi: power(x, hz(m + 1), a, b),
    }));
    // 화음에 없는 음(E4)은 약해야 한다
    out.chordMissing = { E4: power(x, hz(64), a, b), D4: power(x, hz(62), a, b) };

    // 3) 마침화음 7음을 큰 음량으로 쳐도 1.0을 넘지 않는다 (tanh 소프트 클립)
    ({ x } = await render((e) => e.play([38, 50, 62, 66, 69, 74, 78], [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2], 0)));
    out.loud = peak(x);

    // 4) 같은 음을 다시 치면 이전 음은 페이드 중이 된다
    const re = await render((e) => { e.noteOn(69, 0.4, 0); e.noteOn(69, 0.4, 0.5); });
    out.retrigger = { fading: re.eng.voices.map((v) => v.fading) };

    // 5) 서로 다른 음 60개를 동시에 → 페이드 중이 아닌 음은 정확히 48개로 제한
    const many = await render((e) => { for (let i = 0; i < 60; i++) e.noteOn(30 + i, 0.05, 0); }, 1);
    out.voices = { active: many.eng.voices.filter((v) => !v.fading).length, ...peak(many.x) };

    // 6) 합성 시간 (참고)
    const t0 = performance.now();
    const ctx = new OfflineAudioContext(1, 10, SR);
    const eng = new CanonPiano.PianoEngine(ctx);
    const notes = []; for (let m = 38; m <= 90; m += 3) notes.push(m);
    await eng.prewarm(notes);
    out.prewarm = { notes: notes.length, ms: Math.round(performance.now() - t0) };
    return out;
  });
  await page.close();

  check(r.single.at > r.single.lo * 5 && r.single.at > r.single.hi * 5, 'Web Audio: A4 한 음이 440Hz로 울린다');
  check(r.single.bad === 0 && r.single.p > 0.05 && r.single.p <= 1.0, 'Web Audio: 출력이 유한하고 0~1 범위', `peak=${r.single.p.toFixed(3)}`);
  check(r.chord.every((c) => c.at > c.lo * 5 && c.at > c.hi * 5), 'Web Audio: D장조 3화음의 세 음이 모두 동시에 울린다');
  check(r.chordMissing.E4 < r.chordMissing.D4 / 5, 'Web Audio: 화음에 없는 음(E4)은 약하다');
  check(r.loud.bad === 0 && r.loud.p <= 1.0, '마침화음 7음을 크게 쳐도 1.0을 넘지 않는다', `peak=${r.loud.p.toFixed(3)}`);
  check(r.retrigger.fading[0] === true && r.retrigger.fading[1] === false, '같은 음을 다시 치면 이전 음만 페이드아웃');
  check(r.voices.active === 48 && r.voices.bad === 0 && r.voices.p <= 1.0, '서로 다른 60음을 동시에 쳐도 울리는 음은 48개로 제한', `active=${r.voices.active}`);
  console.log(`INFO  음 ${r.prewarm.notes}개 미리 합성: ${r.prewarm.ms} ms (Chromium, 이 컨테이너 기준)`);
}

async function pageChecks(browser, { autoplay, lang, shot }) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 240 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    window.__posted = [];
    window.__started = 0;
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.__posted.push(m) });
    const Orig = window.AudioContext;
    window.AudioContext = class extends Orig {
      constructor(o) {
        super(o);
        window.__ctx = this;
        const make = this.createBufferSource.bind(this);
        this.createBufferSource = () => {
          const s = make();
          const start = s.start.bind(s);
          s.start = (t) => { window.__started++; return start(t); };
          return s;
        };
      }
    };
  });

  const html = buildViewHtml('testnonce', pathToUrl(path.join(media, 'piano.js')), pathToUrl(path.join(media, 'webview.js')));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'canon-view-')), 'view.html');
  fs.writeFileSync(file, html);
  await page.goto(pathToUrl(file));
  await page.waitForFunction(() => window.__posted.some((m) => m.type === 'ready'));

  const S = stringsFor(lang);
  const send = (data) => page.evaluate((d) => window.dispatchEvent(new MessageEvent('message', { data: d })), data);
  await send({ type: 'config', strings: S, enabled: true, volume: 0.8, scoreName: 'Pachelbel - Canon in D (simplified)' });

  const label = autoplay ? '자동 재생 허용' : '자동 재생 차단(기본 정책)';
  const state0 = await page.evaluate(() => window.__ctx.state);
  if (autoplay) {
    check(state0 === 'running', `[${label}] AudioContext가 바로 running`, state0);
  } else {
    check(state0 === 'suspended', `[${label}] AudioContext가 suspended 로 시작`, state0);
    check(await page.isVisible('#needsound'), `[${label}] "소리 켜기" 안내가 보인다`);
    await page.click('#enablesound'); // 사용자 클릭 = 제스처
    await page.waitForFunction(() => window.__ctx.state === 'running');
    check(await page.isHidden('#needsound'), `[${label}] 버튼을 누르면 running 이 되고 안내가 사라진다`);
    check((await page.evaluate(() => window.__posted)).some((m) => m.type === 'state' && m.state === 'running'),
      `[${label}] 확장 쪽에 running 상태를 알린다`);
  }

  await send({ type: 'prewarm', notes: [62, 66, 69, 74] });
  await page.waitForFunction(() => window.__posted.some((m) => m.type === 'prewarmed'));
  check(true, `[${label}] 음색 미리 합성 완료 메시지`);

  await send({ type: 'play', notes: [62, 66, 69], gains: [0.3, 0.3, 0.4], step: 1, total: 65, locked: false, bpm: 80 });
  const started = await page.evaluate(() => window.__started);
  check(started === 3, `[${label}] 화음 3음을 동시에 시작`, `start() ${started}회`);
  const status = await page.textContent('#status');
  check(status.includes('1 / 65'), `[${label}] 상태줄이 갱신된다`, status);

  await send({ type: 'play', notes: [50], gains: [0.3], step: 2, total: 65, locked: true, bpm: 80 });
  check((await page.textContent('#status')).includes('80'), `[${label}] 오토 템포 잠금 표시`, await page.textContent('#status'));

  await page.click('#toggle');
  check((await page.evaluate(() => window.__posted)).some((m) => m.type === 'command' && m.id === 'toggle'),
    `[${label}] 끄기/켜기 버튼이 확장 쪽에 명령을 보낸다`);
  check(errors.length === 0, `[${label}] 콘솔/CSP 오류 없음`, errors.join(' | ') || undefined);

  if (shot) {
    await page.evaluate(() => {
      const r = document.documentElement.style;
      const v = { '--vscode-foreground': '#cccccc', '--vscode-font-family': 'system-ui, sans-serif', '--vscode-font-size': '13px',
        '--vscode-button-background': '#0e639c', '--vscode-button-foreground': '#ffffff', '--vscode-button-hoverBackground': '#1177bb',
        '--vscode-badge-background': '#4d4d4d', '--vscode-badge-foreground': '#ffffff', '--vscode-descriptionForeground': '#9d9d9d' };
      for (const k in v) r.setProperty(k, v[k]);
      document.body.style.background = '#252526';
    });
    await page.screenshot({ path: shot });
  }
  await ctx.close();
}

function pathToUrl(p) { return 'file://' + p; }

(async () => {
  const shot = process.argv[2];
  const allowed = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await engineChecks(allowed);
  await pageChecks(allowed, { autoplay: true, lang: 'ko-KR', shot });
  await allowed.close();
  const strict = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  await pageChecks(strict, { autoplay: false, lang: 'en' });
  await strict.close();
  console.log(failed === 0 ? '\n모든 브라우저 점검 통과' : `\n실패 ${failed}건`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
