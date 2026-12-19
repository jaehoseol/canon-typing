import { Score } from './score';

interface NoteOn { tick: number; note: number }

/**
 * 표준 MIDI 파일(.mid) → 스텝 목록. MidiScoreLoader.java와 같은 규칙이다.
 * 거의 같은 시각(박자의 1/12 이내)에 시작하는 음들은 한 스텝(화음)으로 묶고, 드럼 채널(10번)은 무시한다.
 */
export function parseMidiScore(data: Uint8Array, fileName: string): Score {
  const invalid = () => new Error(`Not a valid MIDI file: ${fileName}`);
  let pos = 0;
  const need = (n: number) => { if (pos + n > data.length) throw invalid(); };
  const u8 = () => { need(1); return data[pos++]; };
  const u16 = () => { need(2); const v = (data[pos] << 8) | data[pos + 1]; pos += 2; return v; };
  const u32 = () => { need(4); const v = data[pos] * 0x1000000 + ((data[pos + 1] << 16) | (data[pos + 2] << 8) | data[pos + 3]); pos += 4; return v; };
  const tag = () => { need(4); const s = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2], data[pos + 3]); pos += 4; return s; };
  const vlq = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = u8();
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw invalid();
  };

  if (tag() !== 'MThd') throw invalid();
  const headerLen = u32();
  if (headerLen < 6) throw invalid();
  u16(); // format
  const trackCount = u16();
  const division = u16();
  pos += headerLen - 6;

  const isPpq = (division & 0x8000) === 0;
  const ons: NoteOn[] = [];

  for (let t = 0; t < trackCount; t++) {
    if (pos >= data.length) break;
    if (tag() !== 'MTrk') throw invalid();
    const len = u32();
    const end = Math.min(pos + len, data.length);
    let tick = 0;
    let running = 0;
    while (pos < end) {
      tick += vlq();
      let status = u8();
      if (status < 0x80) { // running status
        if (running === 0) throw invalid();
        pos--;
        status = running;
      }
      if (status === 0xff) { // meta: 종류(1바이트) + 길이(가변) + 내용
        u8();
        const len = vlq(); // pos를 바꾸는 호출이라 `pos += vlq()`로 쓰면 안 된다
        need(len);
        pos += len;
      } else if (status === 0xf0 || status === 0xf7) { // sysex: 길이(가변) + 내용
        const len = vlq();
        need(len);
        pos += len;
      } else {
        running = status;
        const kind = status & 0xf0;
        const channel = status & 0x0f;
        const d1 = u8();
        const d2 = (kind === 0xc0 || kind === 0xd0) ? 0 : u8();
        if (kind === 0x90 && d2 > 0 && channel !== 9) ons.push({ tick, note: d1 });
      }
    }
    pos = end;
  }

  if (ons.length === 0) throw new Error(`No notes found in ${fileName}`);
  ons.sort((a, b) => a.tick - b.tick || a.note - b.note);

  const tolerance = isPpq ? Math.max(1, Math.floor(division / 12)) : 10;
  const steps: number[][] = [];
  let cur = new Set<number>();
  let groupStart = ons[0].tick;
  for (const on of ons) {
    if (on.tick - groupStart > tolerance) {
      steps.push([...cur].sort((a, b) => a - b));
      cur = new Set<number>();
      groupStart = on.tick;
    }
    cur.add(on.note);
  }
  steps.push([...cur].sort((a, b) => a - b));

  return { name: fileName.replace(/\.[^.]+$/, ''), steps };
}
