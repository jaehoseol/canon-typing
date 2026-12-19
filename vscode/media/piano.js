/*
 * 샘플 파일 없이 피아노 비슷한 소리를 합성하고(PianoSynth.java 포팅) Web Audio로 재생한다(Mixer.java 역할).
 * 웹 뷰(브라우저)와 Node(테스트) 양쪽에서 쓸 수 있도록 UMD 모양으로 썼다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CanonPiano = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_VOICES = 48;
  var RETRIGGER_FADE = 1500 / 44100; // 같은 음을 다시 치면 이전 음은 ~34ms에 걸쳐 끈다 (초)

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Java의 Random(seed) 대신 쓰는 작은 난수 생성기 (음마다 같은 해머 노이즈가 나오도록 시드 고정)
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** sin(wn) · r^n 을 복소수 회전으로 누적 (삼각함수를 샘플마다 호출하지 않아 빠르다) */
  function addPartial(acc, freq, amp, tau, sampleRate) {
    var w = 2.0 * Math.PI * freq / sampleRate;
    var r = Math.exp(-1.0 / (tau * sampleRate));
    var wr = r * Math.cos(w), wi = r * Math.sin(w);
    var re = 1.0, im = 0.0;
    for (var i = 0; i < acc.length; i++) {
      acc[i] += amp * im;
      var nre = re * wr - im * wi;
      im = re * wi + im * wr;
      re = nre;
    }
  }

  /**
   * MIDI 음 하나를 피아노 비슷한 소리로 합성해 Float32Array(-0.9..0.9)로 돌려준다.
   * - 배음 24개까지, 건반이 높을수록 약간씩 높게 벌어지는 비조화성(inharmonicity)
   * - 음마다 두 줄(string): 한 줄은 빨리, 한 줄은 천천히 감쇠 → 피아노 특유의 "퉁-" 하고 길게 남는 소리
   * - 해머가 현을 치는 짧은 노이즈
   */
  function renderNote(midi, sampleRate) {
    var f0 = 440.0 * Math.pow(2.0, (midi - 69) / 12.0);
    var seconds = clamp(6.5 - (midi - 36) * 0.05, 2.5, 6.0);
    var n = Math.floor(seconds * sampleRate);
    var acc = new Float64Array(n);

    var inharm = 0.00006 * Math.exp(0.045 * (midi - 36));
    var tau0 = clamp(3.2 * Math.pow(2.0, -(midi - 48) / 24.0), 0.6, 5.0);

    for (var p = 1; p <= 24; p++) {
      var fp = f0 * p * Math.sqrt(1.0 + inharm * p * p);
      if (fp > 0.42 * sampleRate) break;

      var amp = Math.pow(p, -0.9)
        * (0.25 + Math.abs(Math.sin(Math.PI * p / 7.5))) // 해머 위치에 따른 배음 세기
        * Math.exp(-p * f0 / 6000.0);                     // 높은 배음일수록 약하게
      var tau = tau0 / (1.0 + 0.5 * (p - 1));

      addPartial(acc, fp * 1.00025, amp * 0.65, tau, sampleRate);
      addPartial(acc, fp * 0.99940, amp * 0.35, tau * 2.4, sampleRate);
    }

    // 해머 노이즈 (아주 짧고 약하게)
    var rnd = mulberry32(midi * 7919);
    var lp = 0;
    var noiseLen = Math.floor(0.03 * sampleRate);
    var peakTone = 0, i;
    for (i = 0; i < n; i++) peakTone = Math.max(peakTone, Math.abs(acc[i]));
    for (i = 0; i < noiseLen && i < n; i++) {
      lp += 0.25 * ((rnd() * 2 - 1) - lp);
      acc[i] += lp * 0.06 * peakTone * Math.exp(-i / (0.006 * sampleRate));
    }

    // 어택(2~3ms)과 끝부분 페이드아웃
    var attack = 0.003 * sampleRate;
    var fade = Math.floor(0.08 * sampleRate);
    var peak = 0;
    for (i = 0; i < n; i++) {
      var v = acc[i] * (1.0 - Math.exp(-i / attack));
      if (i >= n - fade) v *= (n - 1 - i) / fade;
      acc[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    var norm = peak > 0 ? 0.9 / peak : 1.0;
    var out = new Float32Array(n);
    for (i = 0; i < n; i++) out[i] = acc[i] * norm;
    return out;
  }

  /** 화음이 겹쳐도 찢어지지 않게 부드럽게 눌러 주는 tanh 곡선. WaveShaper 입력은 -1..1 이라 앞단에서 1/range 로 줄여 넣는다. */
  function tanhCurve(range) {
    var size = 4097;
    var curve = new Float32Array(size);
    for (var i = 0; i < size; i++) curve[i] = Math.tanh(range * ((i / (size - 1)) * 2 - 1));
    return curve;
  }

  /**
   * Web Audio 위의 피아노. 음마다 한 번만 합성해 AudioBuffer로 캐시하고,
   * 음을 칠 때마다 BufferSource를 새로 띄운다 (Mixer.java의 voice 한도·재타건 페이드도 그대로).
   */
  function PianoEngine(ctx) {
    this.ctx = ctx;
    this.buffers = new Map();
    this.voices = [];
    var range = 4;
    this.pre = ctx.createGain();
    this.pre.gain.value = 1 / range;
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = tanhCurve(range);
    this.out = ctx.createGain();
    this.pre.connect(this.shaper);
    this.shaper.connect(this.out);
    this.out.connect(ctx.destination);
  }

  PianoEngine.prototype.setVolume = function (v) {
    this.out.gain.value = clamp(v, 0, 1);
  };

  /** 음 하나의 AudioBuffer (없으면 지금 합성한다 — 보통은 prewarm이 미리 만들어 둔다) */
  PianoEngine.prototype.buffer = function (midi) {
    var buf = this.buffers.get(midi);
    if (!buf) {
      var samples = renderNote(midi, this.ctx.sampleRate);
      buf = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      buf.copyToChannel(samples, 0);
      this.buffers.set(midi, buf);
    }
    return buf;
  };

  /**
   * 악보에 나오는 음들을 미리 합성해 둔다. 한꺼번에 하면 화면이 멈추므로 음 하나씩 하고 사이사이 양보한다.
   * @param {number[]} notes
   * @param {(done:number,total:number)=>void} [onProgress]
   * @param {()=>Promise<void>} [yieldFn]
   * @param {()=>boolean} [cancelled]
   */
  PianoEngine.prototype.prewarm = async function (notes, onProgress, yieldFn, cancelled) {
    var done = 0;
    for (var i = 0; i < notes.length; i++) {
      if (cancelled && cancelled()) return false;
      this.buffer(notes[i]);
      done++;
      if (onProgress) onProgress(done, notes.length);
      if (yieldFn) await yieldFn();
    }
    return true;
  };

  PianoEngine.prototype._fade = function (voice, t) {
    if (voice.fading) return;
    voice.fading = true;
    var end = t + RETRIGGER_FADE;
    voice.gain.gain.cancelScheduledValues(t);
    voice.gain.gain.setValueAtTime(voice.level, t);
    voice.gain.gain.linearRampToValueAtTime(0, end);
    try { voice.src.stop(end + 0.01); } catch (e) { /* 이미 끝난 음 */ }
    voice.endTime = Math.min(voice.endTime, end + 0.01);
  };

  PianoEngine.prototype.noteOn = function (midi, gain, when) {
    var t = when === undefined ? this.ctx.currentTime : when;
    var i;
    // 이미 끝난 음 정리
    this.voices = this.voices.filter(function (v) { return v.endTime > t; });
    // 같은 음을 다시 치면 이전 음은 짧게 끈다
    for (i = 0; i < this.voices.length; i++) {
      if (this.voices[i].key === midi) this._fade(this.voices[i], t);
    }
    var src = this.ctx.createBufferSource();
    var buf = this.buffer(midi);
    src.buffer = buf;
    var g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.pre);
    src.start(t);
    this.voices.push({ key: midi, src: src, gain: g, level: gain, fading: false, endTime: t + buf.duration });
    // 동시에 너무 많이 울리면 가장 오래된 음부터 끈다
    var active = this.voices.filter(function (v) { return !v.fading; });
    for (i = 0; active.length - i > MAX_VOICES; i++) this._fade(active[i], t);
  };

  /** 화음 한 박자: 모든 음을 같은 시각에 친다 */
  PianoEngine.prototype.play = function (notes, gains, when) {
    var t = when === undefined ? this.ctx.currentTime : when;
    for (var i = 0; i < notes.length; i++) this.noteOn(notes[i], gains[i], t);
  };

  PianoEngine.prototype.stopAll = function () {
    var t = this.ctx.currentTime;
    for (var i = 0; i < this.voices.length; i++) this._fade(this.voices[i], t);
  };

  return {
    renderNote: renderNote,
    PianoEngine: PianoEngine,
    MAX_VOICES: MAX_VOICES,
  };
});
