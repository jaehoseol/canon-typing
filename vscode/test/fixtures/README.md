IntelliJ 플러그인의 Java 코드로 만든 기준 데이터다. TypeScript 포팅이 원본과 같은 결과를 내는지 비교하는 데 쓴다.

- `canon-reference.json` — `CanonInD.create()`의 65스텝과 `CanonPlayer.gains()` 값
- `java.mid` — Java(`javax.sound.midi`)가 쓴 MIDI. `MidiScoreLoader.load()`가 읽은 결과는
  `[[60],[62,65,69],[64],[67,71,74,77],[72]]` (화음 안의 음은 몇 틱씩 어긋나 있고, 드럼 채널과 벨로시티 0은 무시된다)
