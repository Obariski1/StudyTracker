import { BehaviorSubject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TopicsComponent } from './topics.component';
import { Topic } from '../../models/topic.model';

describe('semester statistics', () => {
  it('loads topic statistics only for open semesters and reuses them when reopened', async () => {
    const topics: Topic[] = [
      { id: 'one', name: 'One', desc: '', color: '', semester: '1. Semester' },
      { id: 'two', name: 'Two', desc: '', color: '', semester: '2. Semester' },
    ];
    const storage = { topics$: new BehaviorSubject(topics) };
    const semesters = {
      getSelectedSemester: () => 'auto',
      groupTopicsBySemester: () => [
        { label: '2. Semester', topics: [topics[1]] },
        { label: '1. Semester', topics: [topics[0]] },
      ],
      getCurrentSemesterLabel: () => '2. Semester',
    };
    const supabase = {
      getSemesterSessionTotals: vi.fn().mockResolvedValue([
        { semester_label: '1. Semester', session_count: 7, total_seconds: 7200 },
        { semester_label: '2. Semester', session_count: 3, total_seconds: 3600 },
      ]),
      getSemesterTopicSessionTotals: vi.fn().mockImplementation((label: string) => Promise.resolve([
        { topic_id: label === '1. Semester' ? 'one' : 'two', session_count: 3, total_seconds: 3600 },
      ])),
    };
    const component = new TopicsComponent(storage as never, semesters as never, supabase as never, { markForCheck: vi.fn() } as never);

    component.ngOnInit();
    await vi.waitFor(() => expect(component.hasTopicTotals('2. Semester')).toBe(true));

    expect(supabase.getSemesterTopicSessionTotals).toHaveBeenCalledTimes(1);
    expect(supabase.getSemesterTopicSessionTotals).toHaveBeenCalledWith('2. Semester');
    expect(component.semesterSessionCount('1. Semester')).toBe('7');
    expect(component.semesterTotalTime('1. Semester')).toBe('2h 0m');

    component.toggleSemester('1. Semester');
    await vi.waitFor(() => expect(component.hasTopicTotals('1. Semester')).toBe(true));
    expect(component.totalTime('1. Semester', 'one')).toBe('1h 0m');
    component.toggleSemester('1. Semester');
    component.toggleSemester('1. Semester');
    expect(supabase.getSemesterTopicSessionTotals).toHaveBeenCalledTimes(2);
    component.ngOnDestroy();
  });

  it('shows an error instead of zero when semester totals fail to load', async () => {
    const supabase = {
      getSemesterSessionTotals: vi.fn().mockRejectedValue(new Error('offline')),
      getSemesterTopicSessionTotals: vi.fn(),
    };
    const component = new TopicsComponent({} as never, {} as never, supabase as never, { markForCheck: vi.fn() } as never);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await component.refreshStatistics();

    expect(component.semesterTotalsError).toBe(true);
    expect(component.semesterSessionCount('1. Semester')).toBe('–');
    expect(component.semesterTotalTime('1. Semester')).toBe('–');
    consoleError.mockRestore();
  });
});
