/**
 * "오토 템포": 타자가 일정 속도를 넘으면 키 입력과 무관하게 정해진 BPM으로 박자를 이어 간다.
 * (IntelliJ 플러그인의 TempoLock.java와 같은 규칙. VS Code에 의존하지 않는 순수 클래스.)
 *
 *  옵션 꺼짐 : onKey()는 항상 true → 키 한 번에 한 박자.
 *  옵션 켜짐 :
 *    - 최근 windowMs 동안의 평균 타수가 threshold(키/초)를 넘으면 "잠금": 그 키는 평소처럼 한 박자를 연주하고,
 *      이후로는 메트로놈이 BPM 간격으로 다음 박자를 연주한다. 잠긴 동안의 키 입력은 소리를 내지 않는다.
 *    - 평균 타수가 threshold의 절반 이하로 떨어지면(또는 타이핑을 멈추면) 잠금을 풀고 다시 키 한 번에 한 박자.
 * 잠글 때와 풀 때 기준을 다르게 둔(히스테리시스) 이유는 기준 근처에서 모드가 깜빡이지 않게 하기 위해서다.
 */
export class TempoLock {
  static readonly DEFAULT_WINDOW_MS = 2000;

  private recent: number[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private enabled = false;
  private locked = false;
  private threshold = 1.0; // 키/초
  private bpm = 80;
  private nextBeatAt = 0;

  constructor(
    private readonly beat: () => void,
    private readonly clock: () => number = () => performance.now(),
    private readonly windowMs: number = TempoLock.DEFAULT_WINDOW_MS,
  ) {}

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) this.stopLocked();
  }

  isEnabled(): boolean { return this.enabled; }

  setThreshold(keysPerSecond: number): void {
    this.threshold = Math.max(0.1, keysPerSecond);
  }

  getThreshold(): number { return this.threshold; }

  setBpm(value: number): void {
    this.bpm = Math.max(20, Math.min(300, value));
    if (this.locked) { // 템포를 바꾸면 새 간격으로 다시 맞춘다
      this.cancelTimer();
      this.scheduleBeats();
    }
  }

  getBpm(): number { return this.bpm; }

  isLocked(): boolean { return this.locked; }

  /**
   * 키가 눌릴 때마다 호출한다.
   * @returns true면 호출한 쪽이 지금 한 박자를 연주해야 한다(키 입력 모드).
   *          false면 메트로놈이 박자를 맡고 있으므로 이 키는 소리를 내지 않는다.
   */
  onKey(): boolean {
    if (!this.enabled) return true;
    const now = this.clock();
    this.recent.push(now);
    this.prune(now);
    if (this.locked) return false;
    if (this.recent.length > this.threshold * (this.windowMs / 1000)) {
      this.locked = true;
      this.scheduleBeats();
    }
    return true; // 잠기는 순간의 키도 평소처럼 한 박자를 연주하고, 다음 박자부터 메트로놈이 이어받는다
  }

  private tick(): void {
    if (!this.locked) return;
    this.prune(this.clock());
    if (!this.enabled || this.recent.length <= this.threshold * 0.5 * (this.windowMs / 1000)) {
      this.stopLocked();
      return;
    }
    try {
      this.beat();
    } catch {
      // 한 번의 오류로 메트로놈이 죽지 않게
    }
  }

  private scheduleBeats(): void {
    const period = 60000 / this.bpm;
    this.nextBeatAt = this.clock() + period;
    this.arm(period);
  }

  private arm(period: number): void {
    const delay = Math.max(0, this.nextBeatAt - this.clock());
    this.timer = setTimeout(() => {
      this.tick();
      if (!this.locked) return;
      this.nextBeatAt += period;
      if (this.nextBeatAt < this.clock() - period) this.nextBeatAt = this.clock(); // 오래 멈췄다 돌아오면 몰아서 치지 않는다
      this.arm(period);
    }, delay);
  }

  private cancelTimer(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private stopLocked(): void {
    this.locked = false;
    this.cancelTimer();
  }

  private prune(now: number): void {
    let drop = 0;
    while (drop < this.recent.length && now - this.recent[drop] > this.windowMs) drop++;
    if (drop > 0) this.recent.splice(0, drop);
  }

  dispose(): void {
    this.stopLocked();
  }
}
