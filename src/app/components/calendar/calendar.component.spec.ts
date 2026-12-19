import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalendarComponent } from './calendar.component';
import { StudySession } from '../../models/session.model';
import { BehaviorSubject } from 'rxjs';

describe('CalendarComponent sessions', () => {
  afterEach(() => vi.useRealTimers());

  it('offers only topics used during the last seven calendar days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
    const calendar = new CalendarComponent({} as never, {} as never);
    calendar.topics = ['today', 'boundary', 'old', 'future', 'unused'].map(id => ({ id, name: id, desc: '', color: '#000000' }));
    const session = (id: string, topicId: string | null, start: Date): StudySession => ({
      id, topicId, note: '', start: start.toISOString(), end: start.toISOString(), duration: 3600,
    });
    calendar.allSessions = [
      session('1', 'today', new Date(2026, 11, 16, 9)),
      session('2', 'today', new Date(2026, 11, 15, 9)),
      session('3', 'boundary', new Date(2026, 11, 10, 0)),
      session('4', 'old', new Date(2026, 11, 9, 23, 59)),
      session('5', 'future', new Date(2026, 11, 17, 9)),
      session('6', null, new Date(2026, 11, 16, 10)),
    ];

    expect(calendar.recentTopics.map(topic => topic.id)).toEqual(['today', 'boundary']);
  });

  it('keeps older matching sessions filterable and clears filters that are no longer recent', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
    const calendar = new CalendarComponent({} as never, {} as never);
    calendar.calDate = new Date(2026, 11, 1);
    calendar.topics = [{ id: 'topic', name: 'Topic', desc: '', color: '#000000' }];
    const oldStart = new Date(2026, 11, 2, 9).toISOString();
    const recentStart = new Date(2026, 11, 15, 9).toISOString();
    calendar.allSessions = [
      { id: 'old', topicId: 'topic', note: '', start: oldStart, end: oldStart, duration: 3600 },
      { id: 'recent', topicId: 'topic', note: '', start: recentStart, end: recentStart, duration: 3600 },
    ];

    calendar.toggleFilter('topic');
    expect(calendar.days.find(day => !day.otherMonth && day.date.getDate() === 2)?.sessions.map(item => item.id)).toEqual(['old']);
    calendar.allSessions = calendar.allSessions.filter(item => item.id !== 'recent');
    calendar['buildGrid']();
    expect(calendar.activeFilters.size).toBe(0);
    expect(calendar.recentTopics).toEqual([]);
  });

  it('displays and deletes sessions on the selected day', async () => {
    const storage = { deleteSession: vi.fn().mockResolvedValue(undefined) };
    const calendar = new CalendarComponent(storage as never, { markForCheck: vi.fn() } as never);
    const start = new Date(2026, 11, 16, 12, 0);
    const session: StudySession = {
      id: '1', topicId: null, category: 'work', note: '',
      start: start.toISOString(), end: new Date(start.getTime() + 3600000).toISOString(), duration: 3600,
    };
    calendar.calDate = start;
    calendar.allSessions = [session];
    calendar['buildGrid']();
    const day = calendar.days.find(item => !item.otherMonth && item.date.getDate() === 16)!;
    calendar.selectDay(day);
    expect(calendar.selectedDay?.sessions).toEqual([session]);

    calendar.deleteSession(session.id);
    await calendar.confirmDelete();
    expect(storage.deleteSession).toHaveBeenCalledWith('1');
    expect(calendar.selectedDay?.sessions).toEqual([]);
  });

  it('preserves an overnight lecture when editing from the calendar', async () => {
    const storage = { sessionCategoriesAvailable: true, updateSession: vi.fn().mockResolvedValue(undefined) };
    const calendar = new CalendarComponent(storage as never, { markForCheck: vi.fn() } as never);
    const start = new Date(2026, 11, 16, 23, 30);
    const end = new Date(2026, 11, 17, 1, 15);
    const session: StudySession = { id: '1', topicId: null, category: 'lecture', note: '', start: start.toISOString(), end: end.toISOString(), duration: 6300 };

    calendar.editSession(session);
    await calendar.saveSessionEdit();

    expect(storage.updateSession).toHaveBeenCalledWith('1', expect.objectContaining({
      start: start.toISOString(), end: end.toISOString(), duration: 6300, category: 'lecture',
    }));
  });

  it('schedules a view refresh when session data arrives', () => {
    const topics$ = new BehaviorSubject([]);
    const sessions$ = new BehaviorSubject<StudySession[]>([]);
    const cdr = { markForCheck: vi.fn() };
    const calendar = new CalendarComponent({ topics$, sessions$, ensureSessionsLoaded: vi.fn().mockResolvedValue(undefined) } as never, cdr as never);
    calendar.ngOnInit();
    cdr.markForCheck.mockClear();

    sessions$.next([]);

    expect(cdr.markForCheck).toHaveBeenCalled();
    calendar.ngOnDestroy();
  });
});