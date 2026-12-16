import { describe, expect, it, vi } from 'vitest';
import { MainComponent } from './main.component';
import { StudySession } from '../../models/session.model';

describe('work sessions', () => {
  function createComponent(sessions: StudySession[] = []) {
    const storage = {
      sessionCategoriesAvailable: true,
      getSessions: () => sessions,
      saveSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
    };
    const timer = { start: vi.fn(), setMode: vi.fn(), setInitialSeconds: vi.fn() };
    const component = new MainComponent(timer as never, storage as never, {} as never, { detectChanges: vi.fn() } as never);
    return { component, storage, timer };
  }

  it('keeps work out of learning and lecture totals and shows it separately', () => {
    const now = new Date().toISOString();
    const sessions: StudySession[] = [
      { id: '1', topicId: null, note: '', start: now, end: now, duration: 3600 },
      { id: '2', topicId: 'lecture', note: '', start: now, end: now, duration: 1800 },
      { id: '3', topicId: 'lecture', category: 'work', note: '', start: now, end: now, duration: 7200 },
    ];
    const { component } = createComponent(sessions);
    component.topics = [{ id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true }];

    component['refreshStats']();

    expect(component.statTotal).toBe('1h 0m');
    expect(component.statLectureTotal).toBe('0h 30m');
    expect(component.statWeeklyAverage).toBe('1h 30m');
    expect(component.statWorkTotal).toBe('2h 0m');
    expect(component.statCombinedTotal).toBe('3h 30m');
    expect(component.hasWeeklyWork).toBe(true);
    expect(component.weekBars.reduce((total, bar) => total + bar.secsWork, 0)).toBe(7200);
  });

  it('only shows the academic total when the week has no work', () => {
    const now = new Date().toISOString();
    const { component } = createComponent([{ id: '1', topicId: null, note: '', start: now, end: now, duration: 72000 }]);

    component['refreshStats']();

    expect(component.statWeeklyAverage).toBe('20h 0m');
    expect(component.hasWeeklyWork).toBe(false);
  });

  it('calculates 25 hours of study and 33 hours including work', () => {
    const now = new Date().toISOString();
    const { component } = createComponent([
      { id: '1', topicId: null, note: '', start: now, end: now, duration: 20 * 3600 },
      { id: '2', topicId: 'lecture', note: '', start: now, end: now, duration: 5 * 3600 },
      { id: '3', topicId: null, category: 'work', note: '', start: now, end: now, duration: 8 * 3600 },
    ]);
    component.topics = [{ id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true }];

    component['refreshStats']();

    expect(component.statWeeklyAverage).toBe('25h 0m');
    expect(component.statCombinedTotal).toBe('33h 0m');
    expect(component.hasWeeklyWork).toBe(true);
  });

  it('counts explicit lectures and legacy lecture topics without adding them to learning', () => {
    const now = new Date().toISOString();
    const { component } = createComponent([
      { id: '1', topicId: null, category: 'lecture', note: '', start: now, end: now, duration: 3600 },
      { id: '2', topicId: 'legacy', note: '', start: now, end: now, duration: 1800 },
      { id: '3', topicId: null, category: 'study', note: '', start: now, end: now, duration: 7200 },
    ]);
    component.topics = [{ id: 'legacy', name: 'Lecture', desc: '', color: '#000000', isLectureType: true }];

    component['refreshStats']();

    expect(component.statTotal).toBe('2h 0m');
    expect(component.statLectureTotal).toBe('1h 30m');
    expect(component.statWeeklyAverage).toBe('3h 30m');
    expect(component.weekBars.reduce((total, bar) => total + bar.secsLecture, 0)).toBe(5400);
  });

  it('keeps the study timer mode and duration when switching categories', () => {
    const { component, timer } = createComponent();
    component.mode = 'stopwatch';
    component.timerHours = 1;
    component.timerMinutes = 25;

    component.changeCategory('work');
    expect(timer.setMode).not.toHaveBeenCalled();
    expect([component.timerHours, component.timerMinutes]).toEqual([6, 0]);

    component.changeCategory('study');
    expect(timer.setMode).not.toHaveBeenCalled();
    expect([component.timerHours, component.timerMinutes]).toEqual([1, 25]);
  });

  it('suggests the three most recent distinct work lengths, rounded to minutes', () => {
    const sessions: StudySession[] = [
      { id: '1', topicId: null, category: 'work', note: '', start: '', end: '2026-01-03T00:00:00Z', duration: 21610 },
      { id: '2', topicId: null, category: 'work', note: '', start: '', end: '2026-01-05T00:00:00Z', duration: 28800 },
      { id: '3', topicId: null, category: 'work', note: '', start: '', end: '2026-01-04T00:00:00Z', duration: 28810 },
      { id: '4', topicId: null, category: 'work', note: '', start: '', end: '2026-01-02T00:00:00Z', duration: 14400 },
      { id: '5', topicId: null, category: 'work', note: '', start: '', end: '2026-01-01T00:00:00Z', duration: 7200 },
      { id: '6', topicId: null, category: 'study', note: '', start: '', end: '2026-01-06T00:00:00Z', duration: 3600 },
    ];
    const { component } = createComponent(sessions);

    expect(component.recentWorkDurations).toEqual([480, 360, 240]);
    component.changeCategory('work');
    expect([component.timerHours, component.timerMinutes]).toEqual([8, 0]);
    component.selectWorkDuration(360);
    expect([component.timerHours, component.timerMinutes]).toEqual([6, 0]);
  });

  it('does not start an empty countdown', () => {
    const { component, timer } = createComponent();
    component.mode = 'timer';
    component.timerHours = 0;
    component.timerMinutes = 0;

    component.start();
    expect(timer.start).not.toHaveBeenCalled();
  });

  it('immediately records work ending now without starting a timer', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-16T18:00:00Z'));
      const { component, storage, timer } = createComponent();

      component.changeCategory('work');
      component.note = 'Project';
      await component.logDurationEntry();

      expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
        category: 'work', topicId: null, note: 'Project', duration: 6 * 3600,
        start: '2026-12-16T12:00:00.000Z', end: '2026-12-16T18:00:00.000Z',
      }));
      expect(timer.start).not.toHaveBeenCalled();
      expect(component.note).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the work note and shows an error when saving fails', async () => {
    const { component, storage } = createComponent();
    storage.saveSession.mockRejectedValue(new Error('Database unavailable'));
    component.changeCategory('work');
    component.note = 'Project';

    await component.logDurationEntry();

    expect(component.note).toBe('Project');
    expect(component.workEntryError).not.toBe('');
    expect(component.savingWork).toBe(false);
  });

  it('does not save work with an empty duration', async () => {
    const { component, storage } = createComponent();
    component.changeCategory('work');
    component.timerHours = 0;
    component.timerMinutes = 0;

    await component.logDurationEntry();

    expect(storage.saveSession).not.toHaveBeenCalled();
  });

  it('logs and edits work without a study topic', async () => {
    const { component, storage } = createComponent();
    component.loggedTimeMode = 'range';
    component.loggedSessionCategory = 'work';
    component.loggedSessionDate = '2026-12-16';
    component.loggedSessionStartTime = '09:00';
    component.loggedSessionEndTime = '10:00';
    component.loggedSessionTopicId = 'lecture';

    await component.logSession();
    expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({ category: 'work', topicId: null, duration: 3600 }));

    component.editingSessionId = '1';
    component.editingSessionCategory = 'work';
    component.editingSessionDate = '2026-12-16';
    component.editingSessionStartTime = '09:00';
    component.editingSessionEndTime = '10:00';
    component.editingSessionTopicId = 'lecture';

    await component.saveSessionEdit();
    expect(storage.updateSession).toHaveBeenCalledWith('1', expect.objectContaining({ category: 'work', topicId: null, duration: 3600 }));
  });

  it('uses lecture topics with the study timer and keeps them separate in statistics', () => {
    const now = new Date().toISOString();
    const { component, timer } = createComponent([
      { id: '1', topicId: 'lecture', category: 'study', note: '', start: now, end: now, duration: 3600 },
    ]);
    const lecture = { id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true };
    const topic = { id: 'topic', name: 'Topic', desc: '', color: '#000000', isLectureType: false };
    component.topics = [topic, lecture];
    component.currentSemesterTopics = [topic, lecture];
    expect(component.timerCurrentTopics).toEqual([topic]);

    component.changeStudyTopicType('lecture');
    expect(component.timerCurrentTopics).toEqual([lecture]);
    component.start();
    expect(timer.start).not.toHaveBeenCalled();
    component.selectedTopicId = 'lecture';
    component.start();
    expect(timer.start).toHaveBeenCalledWith('lecture', '', 'study');
    component['refreshStats']();
    expect(component.statTotal).toBe('0h 0m');
    expect(component.statLectureTotal).toBe('1h 0m');
    component.openSessionModal();
    expect(component.loggedSessionCategory).toBe('study');
    expect(component.loggedSessionTopicId).toBe('lecture');
  });

  it('preserves the selected topic when switching between topics and lectures', () => {
    const { component } = createComponent();
    component.selectedTopicId = 'topic';
    component.changeStudyTopicType('lecture');
    component.selectedTopicId = 'lecture';
    component.changeStudyTopicType('topic');
    expect(component.selectedTopicId).toBe('topic');
    component.changeStudyTopicType('lecture');
    expect(component.selectedTopicId).toBe('lecture');
  });

  it('keeps older-semester lectures in their semester groups', () => {
    const { component } = createComponent();
    const regular = { id: 'topic', name: 'Topic', desc: '', color: '#000000', isLectureType: false };
    const lecture = { id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true };
    component.otherSemesterTopicGroups = [{ label: '2. Semester', topics: [regular, lecture] }];

    component.changeStudyTopicType('lecture');

    expect(component.timerOtherGroups).toEqual([{ label: '2. Semester', topics: [lecture] }]);
  });

  it('uses the selected lecture topic for manual study entries', async () => {
    const { component, storage } = createComponent();
    component.topics = [{ id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true }];
    component.changeStudyTopicType('lecture');
    component.selectedTopicId = 'lecture';
    component.openSessionModal();
    component.loggedSessionDate = '2026-12-16';
    component.loggedSessionStartTime = '10:00';
    component.loggedDurationHours = 1;
    component.loggedDurationMinutes = 30;

    await component.logSession();

    expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
      category: 'study', topicId: 'lecture', duration: 5400,
    }));
  });

  it('filters manual topics by type and preserves each selection when switching', async () => {
    const { component, storage } = createComponent();
    const topic = { id: 'topic', name: 'Topic', desc: '', color: '#000000', isLectureType: false };
    const lecture = { id: 'lecture', name: 'Lecture', desc: '', color: '#000000', isLectureType: true };
    component.topics = [topic, lecture];
    component.currentSemesterTopics = [topic, lecture];
    component.otherSemesterTopicGroups = [{ label: '2. Semester', topics: [topic, lecture] }];
    component.openSessionModal();
    expect(component.loggedCurrentTopics).toEqual([topic]);
    component.loggedSessionTopicId = 'topic';
    component.changeLoggedStudyTopicType('lecture');
    expect(component.loggedCurrentTopics).toEqual([lecture]);
    expect(component.loggedOtherGroups).toEqual([{ label: '2. Semester', topics: [lecture] }]);
    expect(component.validLoggedLectureTopic).toBe(false);
    await component.logSession();
    expect(storage.saveSession).not.toHaveBeenCalled();
    component.loggedSessionTopicId = 'lecture';
    component.changeLoggedStudyTopicType('topic');
    expect(component.loggedSessionTopicId).toBe('topic');
    component.changeLoggedStudyTopicType('lecture');
    expect(component.loggedSessionTopicId).toBe('lecture');
    expect(component.validLoggedLectureTopic).toBe(true);
  });

  it('uses today for a manual entry when the date is cleared', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 16, 12));
      const { component, storage } = createComponent();
      component.loggedTimeMode = 'range';
      component.loggedSessionDate = '';
      component.loggedSessionStartTime = '09:00';
      component.loggedSessionEndTime = '10:00';

      await component.logSession();

      expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
        start: new Date(2026, 11, 16, 9).toISOString(),
        end: new Date(2026, 11, 16, 10).toISOString(),
      }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('records a manual duration from the chosen start, including across midnight', async () => {
    const { component, storage } = createComponent();
    component.loggedSessionDate = '2026-12-16';
    component.loggedSessionStartTime = '23:30';
    component.loggedTimeMode = 'duration';
    component.loggedDurationHours = 1;
    component.loggedDurationMinutes = 45;

    expect(component.validLoggedSessionTime).toBe(true);
    await component.logSession();

    expect(storage.saveSession).toHaveBeenCalledWith(expect.objectContaining({
      duration: 6300,
      start: new Date(2026, 11, 16, 23, 30).toISOString(),
      end: new Date(2026, 11, 17, 1, 15).toISOString(),
    }));
  });

  it('preserves the end date when editing an overnight lecture', async () => {
    const start = new Date(2026, 11, 16, 23, 30);
    const end = new Date(2026, 11, 17, 1, 15);
    const session: StudySession = { id: 'overnight', topicId: null, category: 'lecture', note: '', start: start.toISOString(), end: end.toISOString(), duration: 6300 };
    const { component, storage } = createComponent([session]);

    component.editSession(session.id);
    expect(component.editingSessionEndDate).toBe('2026-12-17');
    await component.saveSessionEdit();

    expect(storage.updateSession).toHaveBeenCalledWith('overnight', expect.objectContaining({
      start: start.toISOString(), end: end.toISOString(), duration: 6300, category: 'lecture',
    }));
  });

  it('keeps a failed lecture entry open with migration guidance', async () => {
    const { component, storage } = createComponent();
    storage.saveSession.mockRejectedValue({ code: '23514' });
    component.openSessionModal();
    component.loggedSessionCategory = 'lecture';

    await component.logSession();

    expect(component.showSessionModal).toBe(true);
    expect(component.loggedSessionError).toContain('Migration');
  });

  it('rejects invalid manual durations', async () => {
    const { component, storage } = createComponent();
    component.loggedTimeMode = 'duration';
    component.loggedSessionStartTime = '10:00';
    component.loggedDurationHours = 0;
    component.loggedDurationMinutes = 0;

    await component.logSession();
    expect(storage.saveSession).not.toHaveBeenCalled();
    expect(component.validLoggedSessionTime).toBe(false);
  });

  it('moves focus into the manual-entry dialog and restores it on close', () => {
    const { component } = createComponent();
    const dateFocus = vi.fn();
    const triggerFocus = vi.fn();
    component['entryTrigger'] = { nativeElement: { focus: triggerFocus } } as never;
    component.openSessionModal();

    component.entryDate = { nativeElement: { focus: dateFocus } } as never;
    expect(dateFocus).toHaveBeenCalled();
    component.closeSessionModal();
    expect(triggerFocus).toHaveBeenCalled();
  });

  it('defaults manual entries to start time and duration each time the dialog opens', () => {
    const { component } = createComponent();
    component.loggedTimeMode = 'range';
    component.openSessionModal();

    expect(component.loggedTimeMode).toBe('duration');
    expect([component.loggedDurationHours, component.loggedDurationMinutes]).toEqual([0, 25]);
  });
});