# Canon Typing ♪

키를 칠 때마다 **파헬벨 '캐논'(D장조)** 이 한 박자씩 피아노 소리로 나오는 VS Code 확장입니다.
음이 하나면 한 음, 화음이면 화음이 한꺼번에 울려서, 코딩 속도가 곧 연주 속도가 됩니다.
(JetBrains/PyCharm용 [Canon Typing](https://github.com/jaehoseol/canon-typing)의 VS Code 버전입니다.)

*Every keystroke plays the next beat of Pachelbel's Canon in D — a single note or a whole chord — with a synthesized piano. No sample files.*

## 사용법

1. 설치하면 **탐색기(Explorer) 아래에 "Canon Typing" 패널**이 생깁니다. 이 패널이 소리를 냅니다. **패널을 한 번 열어 두세요.**
   (다른 사이드바 탭으로 바꾸거나 접어 두어도 소리는 계속 납니다.)
2. VS Code를 켠 직후에는 브라우저 정책 때문에 소리가 막혀 있을 수 있습니다. 첫 타자에서 자동으로 허용을 시도하고,
   그래도 안 풀리면 패널에 **"🔊 소리 켜기"** 안내가 보이니 버튼을 한 번 눌러 주세요. (이 설정은 창을 새로 열 때마다 처음부터 다시입니다.)
3. 에디터에서 타자를 치면 키 한 번에 한 박자씩 연주됩니다. 상태 표시줄 `♪ Canon 12/65`를 누르면 켜고 끕니다.

## 오토 템포

타자가 빨라지면 **키 입력과 무관하게 정해진 박자로** 연주합니다. 끄면 키 한 번에 정확히 한 박자입니다.

- 최근 2초의 평균 타수가 기준(기본 **1키/초**)을 넘으면 정박(기본 **80 BPM**)으로 잠깁니다.
- 평균 타수가 기준의 절반 이하로 느려지거나 타이핑을 멈추면 풀리고, 곡은 끊기지 않고 이어집니다.
- 명령: `Canon Typing: Toggle Auto-Tempo`, `Canon Typing: Auto-Tempo Settings...` (또는 설정에서 변경)

## 명령 (`Ctrl/Cmd+Shift+P`)

| 명령 | 설명 |
|---|---|
| Canon Typing: Turn On/Off | 켜기/끄기 |
| Canon Typing: Toggle Auto-Tempo / Auto-Tempo Settings... | 오토 템포 |
| Canon Typing: Restart from the Beginning | 곡을 처음부터 |
| Canon Typing: Play Test Sound | 소리 확인용 D장조 화음 |
| Canon Typing: Load MIDI Score... / Use Built-in Score | 내 MIDI 악보 사용 / 내장 악보로 복귀 |
| Canon Typing: Open Sound Panel | 소리 패널 열기 |

## 설정

| 설정 | 기본값 | 설명 |
|---|---|---|
| `canonTyping.enabled` | `true` | 켜기/끄기 |
| `canonTyping.volume` | `1` | 전체 음량 (0~1) |
| `canonTyping.autoTempo.enabled` | `false` | 오토 템포 |
| `canonTyping.autoTempo.keysPerSecond` | `1` | 오토 템포가 걸리는 타수 (키/초) |
| `canonTyping.autoTempo.bpm` | `80` | 오토 템포의 박자 |

## 내장 악보와 MIDI

내장 악보는 캐논의 화음 진행과 베이스, 계단식으로 내려오는 선율을 뼈대로 만든 **간략판**(65박자, 끝나면 처음으로)이라 정식 악보를 그대로 옮긴 것은 아닙니다.
더 정확한 연주를 원하면 `Load MIDI Score...`로 `.mid` 파일을 불러오세요. 거의 같은 시각에 시작하는 음은 한 박자의 화음으로 묶이고, 드럼 채널(10번)은 무시됩니다.

## 알아 둘 점

- **에디터 입력만 감지합니다.** VS Code는 확장에 "키가 눌렸다"는 이벤트를 주지 않아서, 활성 에디터의 문서가 키 한 번만큼 바뀐 것을 입력으로 봅니다.
  그래서 **통합 터미널, Copilot 채팅 입력창 등은 감지하지 못합니다.** (JetBrains 버전은 이런 곳도 감지합니다.)
- 붙여넣기, 자동완성/Copilot 제안 수락, 포맷터처럼 한 번에 많이 바뀌는 변화는 키 입력으로 세지 않습니다.
  Backspace, Enter, Tab/Shift+Tab, 한글 입력, 괄호 자동 닫기는 한 번으로 셉니다. (공백 입력·삭제는 에디터의 탭 크기 이하일 때만 키 입력으로 봅니다.)
- 소리는 패널(웹 뷰)이 내므로 **패널이 한 번도 열리지 않은 창에서는 소리가 나지 않고**, 안내 메시지가 한 번 나옵니다.
  이때 곡은 넘어가지 않습니다.
- 처음에 악보의 음색을 미리 합성하느라 1~2초 걸릴 수 있습니다.

## 라이선스

MIT © 연우아빠
