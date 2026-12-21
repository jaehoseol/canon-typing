import { gains } from './audio/gains';
import { Score } from './score/score';

export interface Beat {
  notes: readonly number[];
  gains: number[];
  /** 방금 연주한 스텝의 번호 (1부터) */
  step: number;
  total: number;
}

/** 악보와 "지금 몇 번째 박자인가"를 들고 있다가, next()가 불릴 때마다 다음 스텝을 돌려준다. */
export class CanonPlayer {
  private index = 0;

  constructor(private score: Score) {}

  setScore(score: Score): void {
    this.score = score;
    this.index = 0;
  }

  getScore(): Score { return this.score; }

  restart(): void { this.index = 0; }

  /** 다음에 연주할 스텝의 번호 (0부터) */
  position(): number { return this.index; }

  /** 현재 박자를 돌려주고 다음 박자로 넘어간다. 끝에 다다르면 처음으로 돌아간다. */
  next(): Beat {
    const notes = this.score.steps[this.index];
    const step = this.index + 1;
    this.index = (this.index + 1) % this.score.steps.length;
    return { notes, gains: gains(notes), step, total: this.score.steps.length };
  }
}
