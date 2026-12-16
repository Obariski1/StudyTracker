import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimerService } from './timer.service';

describe('TimerService work sessions', () => {
  afterEach(() => vi.useRealTimers());

  it('persists the selected category when the timer stops', () => {
    vi.useFakeTimers();
    const storage = { saveSession: vi.fn().mockResolvedValue(undefined) };
    const timer = new TimerService(storage as never);

    timer.start(null, 'Project', 'work');
    vi.advanceTimersByTime(6000);
    const session = timer.stop();

    expect(session).toEqual(expect.objectContaining({ category: 'work', topicId: null, duration: 6 }));
    expect(storage.saveSession).toHaveBeenCalledWith(session);
  });

  it.each(['stopwatch', 'timer'] as const)('saves a lecture topic as a study session in %s mode', mode => {
    vi.useFakeTimers();
    const storage = { saveSession: vi.fn().mockResolvedValue(undefined) };
    const timer = new TimerService(storage as never);
    timer.setMode(mode);
    if (mode === 'timer') timer.setInitialSeconds(60);

    timer.start('lecture-topic', 'Lecture', 'study');
    vi.advanceTimersByTime(6000);
    timer.stop();

    expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
      category: 'study', topicId: 'lecture-topic', duration: 6,
    }));
  });

  it('uses elapsed time and stops a delayed countdown at its planned end', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T08:00:00Z'));
    const storage = { saveSession: vi.fn().mockResolvedValue(undefined) };
    const timer = new TimerService(storage as never);
    timer.setMode('timer');
    timer.setInitialSeconds(6 * 3600);
    timer.start(null, 'Work', 'work');
    expect(timer.runningCategory).toBe('work');

    vi.setSystemTime(new Date('2026-12-16T15:00:00Z'));
    vi.advanceTimersByTime(1000);

    expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
      category: 'work',
      duration: 6 * 3600,
      start: '2026-12-16T08:00:00.000Z',
      end: '2026-12-16T14:00:00.000Z',
    }));
    expect(timer.runningCategory).toBeNull();
  });

  it('records elapsed time when a countdown is stopped early', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T08:00:00Z'));
    const storage = { saveSession: vi.fn().mockResolvedValue(undefined) };
    const timer = new TimerService(storage as never);
    timer.setMode('timer');
    timer.setInitialSeconds(6 * 3600);
    timer.start(null, '', 'work');

    vi.setSystemTime(new Date('2026-12-16T10:00:00Z'));
    expect(timer.stop()).toEqual(expect.objectContaining({ duration: 2 * 3600 }));
  });
});