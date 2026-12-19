/** 사이드바 패널에 보여 줄 문구 (VS Code 표시 언어에 따라 한국어/영어). */
export interface Strings {
  title: string;
  on: string;
  off: string;
  enable: string;
  disable: string;
  step: string;
  modeKey: string;
  modeAuto: string; // {bpm}
  needSound: string;
  enableSound: string;
  preparing: string; // {done} {total}
  readyHint: string;
  // 알림창·입력창
  hintOpenPanel: string;
  openPanel: string;
  hintEnableSound: string;
  midiLoaded: string; // {name} {steps}
  midiFailed: string; // {error}
  usingBuiltIn: string;
  restarted: string;
  autoTempoOn: string;
  autoTempoOff: string;
  promptKeys: string;
  promptBpm: string;
  invalidNumber: string; // {min} {max}
  canonOn: string;
  canonOff: string;
  statusTooltip: string;
}

const ko: Strings = {
  title: '♪ Canon Typing',
  on: '켜짐',
  off: '꺼짐',
  enable: '켜기',
  disable: '끄기',
  step: '박자',
  modeKey: '키 입력마다 한 박자',
  modeAuto: '오토 템포 {bpm} BPM 잠금',
  needSound: '브라우저 정책 때문에 소리가 막혀 있어요. 아래 버튼을 한 번 눌러 주세요.',
  enableSound: '🔊 소리 켜기',
  preparing: '피아노 음색 준비 중… {done}/{total}',
  readyHint: '에디터에서 타자를 치면 한 박자씩 연주돼요.',
  hintOpenPanel: 'Canon Typing은 탐색기 아래의 "Canon Typing" 패널에서 소리를 냅니다. 패널을 한 번 열어 주세요.',
  openPanel: '패널 열기',
  hintEnableSound: 'Canon Typing 패널에서 "소리 켜기"를 한 번 눌러 주세요.',
  midiLoaded: '"{name}" 악보를 불러왔어요 ({steps}박자).',
  midiFailed: 'MIDI 파일을 불러오지 못했어요: {error}',
  usingBuiltIn: '내장 캐논 악보를 사용합니다.',
  restarted: '캐논을 처음부터 다시 시작합니다.',
  autoTempoOn: '오토 템포 켜짐',
  autoTempoOff: '오토 템포 꺼짐',
  promptKeys: '오토 템포가 걸리는 타자 속도 (키/초, {min}~{max})',
  promptBpm: '오토 템포의 박자 (BPM, {min}~{max})',
  invalidNumber: '{min}~{max} 사이의 숫자를 입력하세요.',
  canonOn: 'Canon Typing 켜짐',
  canonOff: 'Canon Typing 꺼짐',
  statusTooltip: 'Canon Typing — 클릭하면 켜고 끕니다',
};

const en: Strings = {
  title: '♪ Canon Typing',
  on: 'On',
  off: 'Off',
  enable: 'Turn on',
  disable: 'Turn off',
  step: 'Beat',
  modeKey: 'one beat per keystroke',
  modeAuto: 'auto-tempo locked at {bpm} BPM',
  needSound: 'Audio is blocked until you click once. Press the button below.',
  enableSound: '🔊 Enable sound',
  preparing: 'Preparing piano tones… {done}/{total}',
  readyHint: 'Type in an editor to play one beat per keystroke.',
  hintOpenPanel: 'Canon Typing plays its sound from the "Canon Typing" panel below the Explorer. Please open the panel once.',
  openPanel: 'Open panel',
  hintEnableSound: 'Press "Enable sound" in the Canon Typing panel once.',
  midiLoaded: 'Loaded "{name}" ({steps} beats).',
  midiFailed: 'Could not load the MIDI file: {error}',
  usingBuiltIn: 'Using the built-in Canon score.',
  restarted: 'Canon restarted from the beginning.',
  autoTempoOn: 'Auto-tempo on',
  autoTempoOff: 'Auto-tempo off',
  promptKeys: 'Typing speed that triggers auto-tempo (keys/second, {min}-{max})',
  promptBpm: 'Auto-tempo beat (BPM, {min}-{max})',
  invalidNumber: 'Enter a number between {min} and {max}.',
  canonOn: 'Canon Typing on',
  canonOff: 'Canon Typing off',
  statusTooltip: 'Canon Typing — click to toggle',
};

export function stringsFor(language: string): Strings {
  return language.toLowerCase().startsWith('ko') ? ko : en;
}

export function fmt(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : ''));
}
