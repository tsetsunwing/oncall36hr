import { describe, expect, it } from 'vitest';
import { getConfig, getContent } from '@/content';
import { createEngine, REPORT_MISSING_TEXT, type EngineEvent, type GameState } from '@/engine';
import { selectGameView, type ViewEnv } from './gameView';

const baseConfig = getConfig();
const config = { ...baseConfig, clock: { ...baseConfig.clock, pauseWhileAiPending: false } };
const tables = getContent().tables;
const engine = createEngine(config, { tables });
const env: ViewEnv = { tables, config };

const say = (text: string): EngineEvent => ({
  type: 'PLAYER_INTENT',
  intent: { type: 'SUBMIT_CHAT', patientId: 'p1', text },
});

function run(state: GameState, events: EngineEvent[]): GameState {
  return events.reduce((s, e) => engine.reduce(s, e).state, state);
}

const tick = (gameSeconds: number): EngineEvent => ({
  type: 'TICK',
  dtRealMs: (gameSeconds / 12) * 1000,
});

describe('報告內容狀態（ViewModel）', () => {
  it('報告時間未到：等待報告，沒有報告內容；到時後顯示內容尚未設定', () => {
    let state = run(
      engine.init({ seed: 'rv-1', mode: 'NIGHT', difficulty: 'MEDIUM', playerRank: 'MO' }),
      [say('cxr')],
    );
    state = run(state, [tick(1000)]);
    const waiting = selectGameView(state, env);
    expect(waiting.orders[0]?.resultStatus).toBe('PENDING');
    expect(waiting.reports).toHaveLength(0);

    state = run(state, [tick(2000)]);
    const due = selectGameView(state, env);
    expect(due.orders[0]?.resultStatus).toBe('REPORTED');
    expect(due.reports[0]).toMatchObject({
      kind: 'REPORT',
      text: REPORT_MISSING_TEXT,
      contentStatus: 'MISSING',
      reviewPending: false,
    });
  });
});
