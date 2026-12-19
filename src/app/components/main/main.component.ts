import { ChangeDetectorRef, Component, ElementRef, OnInit, OnDestroy, ViewChild, ViewRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { TimerService } from '../../services/timer.service';
import { StorageService } from '../../services/storage.service';
import { SemesterService, TopicGroup } from '../../services/semester.service';
import { Topic } from '../../models/topic.model';
import { SessionCategory, StudySession } from '../../models/session.model';
import { TopicSelectComponent } from '../shared/topic-select/topic-select.component';

interface DayBar { label: string; secsLearning: number; secsLecture: number; secsWork: number; isToday: boolean; dateIso: string; }

@Component({
  selector: 'app-main',
  standalone: true,
  imports: [CommonModule, FormsModule, TopicSelectComponent],
  templateUrl: './main.component.html',
})
export class MainComponent implements OnInit, OnDestroy {
  @ViewChild('entryTrigger') private entryTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('entryDate') set entryDate(element: ElementRef<HTMLInputElement> | undefined) {
    if (element && this.showSessionModal) element.nativeElement.focus();
  }

  private readonly fullscreenBodyClass = 'timer-fullscreen-active';
  private readonly appLocale = 'de-CH';
  private readonly appTimeZone = 'Europe/Berlin';
  private readonly sessionDriftToleranceMs = 2 * 60 * 1000;

  // Timer state
  seconds = 0;
  running = false;
  selectedTopicId = '';
  private selectedStudyTopicId = '';
  private selectedLectureTopicId = '';
  studyTopicType: 'topic' | 'lecture' = 'topic';
  selectedCategory: 'study' | 'work' = 'study';
  note = '';
  mode: 'stopwatch' | 'timer' = 'stopwatch';
  timerHours = 0;
  timerMinutes = 25;
  timerFullscreen = false;
  savingWork = false;
  workEntryError = '';
  private studyTimerHours = 0;
  private studyTimerMinutes = 25;

  // Session logging modal
  showSessionModal = false;
  showDeleteConfirm = false;
  deleteConfirmSessionId: string | null = null;
  loggedSessionDate = '';
  loggedSessionStartTime = '';
  loggedSessionEndTime = '';
  loggedTimeMode: 'range' | 'duration' = 'duration';
  loggedDurationHours = 0;
  loggedDurationMinutes = 25;
  loggedSessionTopicId = '';
  loggedStudyTopicType: 'topic' | 'lecture' = 'topic';
  private loggedStudyTopicId = '';
  private loggedLectureTopicId = '';
  loggedSessionCategory: SessionCategory = 'study';
  loggedSessionNote = '';
  savingLoggedSession = false;
  loggedSessionError = '';

  // Session editing modal
  showEditSessionModal = false;
  editingSessionId: string | null = null;
  editingSessionDate = '';
  editingSessionEndDate = '';
  editingSessionStartTime = '';
  editingSessionEndTime = '';
  editingSessionTopicId = '';
  editingSessionCategory: SessionCategory = 'study';
  editingAllowsLegacyLecture = false;
  editingSessionNote = '';
  savingSessionEdit = false;
  editingSessionError = '';

  // Data
  topics: Topic[] = [];
  currentSemesterTopics: Topic[] = [];
  otherSemesterTopicGroups: TopicGroup[] = [];
  recentSessions: StudySession[] = [];
  weekBars: DayBar[] = [];
  selectedWeekOffset = 0;
  selectedWeekLabel = '';
  selectedWeekDayIso: string | null = null;
  displayedSessions: StudySession[] = [];
  statTotal = '0m';
  statAverage = '0m';
  statLectureTotal = '0m';
  statWorkTotal = '0m';
  statWeeklyAverage = '0h 0min';
  statCombinedTotal = '0h 0m';
  hasWeeklyWork = false;

  private subs = new Subscription();

  constructor(
    public timer: TimerService,
    public storage: StorageService,
    private semesterService: SemesterService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    void this.storage.ensureSessionsLoaded();
    this.subs.add(this.timer.seconds$.subscribe(s => (this.seconds = s)));
    this.subs.add(this.timer.running$.subscribe(r => (this.running = r)));
    this.subs.add(this.timer.mode$.subscribe(m => (this.mode = m)));
    if (this.timer.runningCategory === 'work') {
      this.selectedCategory = 'work';
      this.timerHours = Math.floor(this.timer.configuredSeconds / 3600);
      this.timerMinutes = Math.floor((this.timer.configuredSeconds % 3600) / 60);
    }
    this.subs.add(this.storage.topics$.subscribe(t => {
      this.topics = t;
      const { current, otherGroups } = this.semesterService.splitTopicsByCurrentSemester(t);
      this.currentSemesterTopics = current;
      this.otherSemesterTopicGroups = otherGroups;
      this.refreshStats();
      console.log('Main: Topics updated:', t);
      this.scheduleViewUpdate();
    }));
    this.subs.add(this.storage.sessions$.subscribe(sessions => {
      console.log('Main: Sessions updated:', sessions);
      this.refreshStats();
      this.scheduleViewUpdate();
    }));
    this.refreshStats();
    this.scheduleViewUpdate();
  }

  ngOnDestroy(): void {
    this.setTimerFullscreenMode(false);
    this.subs.unsubscribe();
  }

  toggleMode(): void {
    if (this.selectedCategory !== 'study') return;
    this.timer.setMode(this.mode === 'stopwatch' ? 'timer' : 'stopwatch');
  }

  changeCategory(category: 'study' | 'work'): void {
    if (this.running || this.savingWork || category === this.selectedCategory) return;

    if (category !== 'study') {
      if (this.selectedCategory === 'study') {
        this.studyTimerHours = this.timerHours;
        this.studyTimerMinutes = this.timerMinutes;
      }
      this.selectedCategory = category;
      this.selectWorkDuration(this.recentWorkDurations[0] ?? 360);
    } else {
      this.selectedCategory = category;
      this.timerHours = this.studyTimerHours;
      this.timerMinutes = this.studyTimerMinutes;
    }
    this.workEntryError = '';
  }

  get recentWorkDurations(): number[] {
    return this.getRecentDurations(session => session.category === 'work');
  }

  changeStudyTopicType(type: 'topic' | 'lecture'): void {
    if (this.running || type === this.studyTopicType) return;
    if (this.studyTopicType === 'lecture') this.selectedLectureTopicId = this.selectedTopicId;
    else this.selectedStudyTopicId = this.selectedTopicId;
    this.studyTopicType = type;
    this.selectedTopicId = type === 'lecture' ? this.selectedLectureTopicId : this.selectedStudyTopicId;
  }

  get timerCurrentTopics(): Topic[] {
    return this.currentTopicsForType(this.studyTopicType);
  }

  get timerOtherGroups(): TopicGroup[] {
    return this.otherGroupsForType(this.studyTopicType);
  }

  get loggedCurrentTopics(): Topic[] {
    return this.currentTopicsForType(this.loggedStudyTopicType);
  }

  get loggedOtherGroups(): TopicGroup[] {
    return this.otherGroupsForType(this.loggedStudyTopicType);
  }

  private currentTopicsForType(type: 'topic' | 'lecture'): Topic[] {
    return this.currentSemesterTopics.filter(topic => !!topic.isLectureType === (type === 'lecture'));
  }

  private otherGroupsForType(type: 'topic' | 'lecture'): TopicGroup[] {
    return this.otherSemesterTopicGroups
      .map(group => ({ ...group, topics: group.topics.filter(topic => !!topic.isLectureType === (type === 'lecture')) }))
      .filter(group => group.topics.length > 0);
  }

  get validLectureTopic(): boolean {
    return this.studyTopicType !== 'lecture' || this.topics.some(topic => topic.id === this.selectedTopicId && topic.isLectureType);
  }

  private getRecentDurations(matches: (session: StudySession) => boolean): number[] {
    const sessions = this.storage.getSessions()
      .filter(session => matches(session) && session.duration > 0)
      .slice()
      .sort((first, second) => new Date(second.end).getTime() - new Date(first.end).getTime());
    const durations = sessions.map(session => Math.round(session.duration / 60))
      .filter(minutes => minutes > 0 && minutes <= 5999);
    return [...new Set(durations)].slice(0, 3);
  }

  selectWorkDuration(minutes: number): void {
    if (this.running) return;
    this.timerHours = Math.floor(minutes / 60);
    this.timerMinutes = minutes % 60;
  }

  get validTimerDuration(): boolean {
    return Number.isInteger(this.timerHours) && this.timerHours >= 0 && this.timerHours <= 99 &&
      Number.isInteger(this.timerMinutes) && this.timerMinutes >= 0 && this.timerMinutes <= 59 &&
      this.timerHours * 60 + this.timerMinutes > 0;
  }

  toggleTimerMinimized(): void {
    if (this.timerFullscreen) {
      this.setTimerFullscreenMode(false);
      return;
    }

    if (this.running) {
      this.setTimerFullscreenMode(true);
    }
  }

  private setTimerFullscreenMode(enabled: boolean): void {
    this.timerFullscreen = enabled;

    if (enabled) {
      document.body.classList.add(this.fullscreenBodyClass);
    } else {
      document.body.classList.remove(this.fullscreenBodyClass);
    }
  }

  start(): void {
    if (this.selectedCategory !== 'study' || !this.validLectureTopic) return;
    if (this.mode === 'timer') {
      if (!this.validTimerDuration) return;
      const totalSeconds = this.timerHours * 3600 + this.timerMinutes * 60;
      this.timer.setInitialSeconds(totalSeconds);
    }
    this.timer.start(this.selectedTopicId || null, this.note, 'study');
  }

  async logDurationEntry(): Promise<void> {
    if (this.selectedCategory === 'study' || this.running || this.savingWork ||
        !this.storage.sessionCategoriesAvailable || !this.validTimerDuration) return;

    const duration = this.timerHours * 3600 + this.timerMinutes * 60;
    const end = Date.now();
    const session: StudySession = {
      id: end.toString(),
      category: 'work',
      topicId: null,
      note: this.note,
      start: new Date(end - duration * 1000).toISOString(),
      end: new Date(end).toISOString(),
      duration,
    };

    this.savingWork = true;
    this.workEntryError = '';
    try {
      await this.storage.saveSession(session);
      this.note = '';
    } catch (error) {
      console.error('Error logging session:', error);
      this.workEntryError = 'Die Arbeitszeit konnte nicht gespeichert werden. Bitte versuche es erneut.';
    } finally {
      this.savingWork = false;
      this.scheduleViewUpdate();
    }
  }

  stop(): void {
    this.timer.stop();
    this.note = '';
    this.selectedTopicId = '';
    if (this.studyTopicType === 'lecture') this.selectedLectureTopicId = '';
    else this.selectedStudyTopicId = '';
  }

  reset(): void {
    this.timer.reset();
  }

  deleteSession(id: string): void {
    this.deleteConfirmSessionId = id;
    this.showDeleteConfirm = true;
  }

  cancelDeleteSession(): void {
    this.showDeleteConfirm = false;
    this.deleteConfirmSessionId = null;
  }

  confirmDeleteSession(): void {
    if (this.deleteConfirmSessionId) {
      this.storage.deleteSession(this.deleteConfirmSessionId);
      this.cancelDeleteSession();
    }
  }

  openSessionModal(): void {
    this.loggedSessionDate = this.getLocalDateString(new Date());
    // Set default times (e.g., 13:00 to 13:25)
    this.loggedSessionStartTime = '13:00';
    this.loggedSessionEndTime = '13:25';
    this.loggedTimeMode = 'duration';
    this.loggedDurationHours = 0;
    this.loggedDurationMinutes = 25;
    this.loggedStudyTopicType = this.selectedCategory === 'study' ? this.studyTopicType : 'topic';
    this.loggedSessionTopicId = this.selectedCategory === 'study' && this.studyTopicType === 'lecture' ? this.selectedTopicId : '';
    this.loggedStudyTopicId = '';
    this.loggedLectureTopicId = this.loggedSessionTopicId;
    this.loggedSessionCategory = this.selectedCategory;
    this.loggedSessionNote = '';
    this.loggedSessionError = '';
    this.showSessionModal = true;
  }

  closeSessionModal(): void {
    if (this.savingLoggedSession) return;
    const wasOpen = this.showSessionModal;
    this.showSessionModal = false;
    if (wasOpen) this.entryTrigger?.nativeElement.focus();
  }

  changeLoggedStudyTopicType(type: 'topic' | 'lecture'): void {
    if (this.savingLoggedSession || type === this.loggedStudyTopicType) return;
    if (this.loggedStudyTopicType === 'lecture') this.loggedLectureTopicId = this.loggedSessionTopicId;
    else this.loggedStudyTopicId = this.loggedSessionTopicId;
    this.loggedStudyTopicType = type;
    this.loggedSessionTopicId = type === 'lecture' ? this.loggedLectureTopicId : this.loggedStudyTopicId;
  }

  get validLoggedLectureTopic(): boolean {
    return this.loggedSessionCategory !== 'study' || this.loggedStudyTopicType !== 'lecture' ||
      this.topics.some(topic => topic.id === this.loggedSessionTopicId && topic.isLectureType);
  }

  trapEntryDialogFocus(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    const dialog = event.currentTarget as HTMLElement;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(element => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (keyboardEvent.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!keyboardEvent.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  get validLoggedSessionTime(): boolean {
    if (!this.loggedSessionStartTime) return false;
    if (this.loggedTimeMode === 'range') {
      return !!this.loggedSessionEndTime && this.loggedSessionEndTime > this.loggedSessionStartTime;
    }
    return Number.isInteger(this.loggedDurationHours) && this.loggedDurationHours >= 0 && this.loggedDurationHours <= 99 &&
      Number.isInteger(this.loggedDurationMinutes) && this.loggedDurationMinutes >= 0 && this.loggedDurationMinutes <= 59 &&
      this.loggedDurationHours * 60 + this.loggedDurationMinutes > 0;
  }

  get loggedDurationEndLabel(): string {
    if (!this.validLoggedSessionTime || this.loggedTimeMode !== 'duration') return '';
    const selectedDate = this.loggedSessionDate || this.getLocalDateString(new Date());
    const [year, month, day] = selectedDate.split('-').map(Number);
    const [hours, minutes] = this.loggedSessionStartTime.split(':').map(Number);
    const start = new Date(year, month - 1, day, hours, minutes);
    const end = new Date(start.getTime() + (this.loggedDurationHours * 60 + this.loggedDurationMinutes) * 60000);
    if (!Number.isFinite(end.getTime())) return '';
    const dateSuffix = this.getLocalDateString(start) === this.getLocalDateString(end)
      ? '' : ` · ${end.toLocaleDateString(this.appLocale)}`;
    return `${this.formatTimeInput(end)}${dateSuffix}`;
  }

  async logSession(): Promise<void> {
    if (this.savingLoggedSession || !this.validLoggedSessionTime || !this.validLoggedLectureTopic) return;
    if (this.loggedSessionCategory !== 'study' && !this.storage.sessionCategoriesAvailable) return;

    const selectedDate = this.loggedSessionDate || this.getLocalDateString(new Date());
    const [year, month, day] = selectedDate.split('-').map(part => Number(part));
    
    // Parse start and end times (HH:MM format)
    const [startHour, startMin] = this.loggedSessionStartTime.split(':').map(Number);
    const startDate = new Date(year, month - 1, day, startHour, startMin, 0, 0);
    const [endHour, endMin] = this.loggedSessionEndTime.split(':').map(Number);
    const endDate = this.loggedTimeMode === 'duration'
      ? new Date(startDate.getTime() + (this.loggedDurationHours * 60 + this.loggedDurationMinutes) * 60000)
      : new Date(year, month - 1, day, endHour, endMin, 0, 0);
    
    const durationSeconds = Math.round((endDate.getTime() - startDate.getTime()) / 1000);

    if (durationSeconds <= 0) return;
    
    const session: StudySession = {
      id: Date.now().toString(),
      topicId: this.loggedSessionCategory === 'work' ? null : this.loggedSessionTopicId || null,
      category: this.loggedSessionCategory,
      note: this.loggedSessionNote,
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      duration: durationSeconds,
    };

    this.savingLoggedSession = true;
    this.loggedSessionError = '';
    try {
      await this.storage.saveSession(session);
      this.savingLoggedSession = false;
      this.closeSessionModal();
    } catch (error) {
      console.error('Error logging session:', error);
      this.loggedSessionError = session.category === 'lecture' && typeof error === 'object' && error !== null && 'code' in error && error.code === '23514'
        ? 'Bitte zuerst die Supabase-Migration für Vorlesungen ausführen.'
        : 'Die Sitzung konnte nicht gespeichert werden. Bitte versuche es erneut.';
    } finally {
      this.savingLoggedSession = false;
      this.scheduleViewUpdate();
    }
  }

  editSession(sessionId: string): void {
    const session = this.storage.getSessions().find(s => s.id === sessionId);
    if (!session) return;

    this.editingSessionId = sessionId;
    const startDate = new Date(session.start);
    const endDate = new Date(session.end);

    this.editingSessionDate = this.getLocalDateString(startDate);
    this.editingSessionEndDate = this.getLocalDateString(endDate);
    this.editingSessionStartTime = this.formatTimeInput(startDate);
    this.editingSessionEndTime = this.formatTimeInput(endDate);
    this.editingSessionTopicId = session.topicId || '';
    this.editingSessionCategory = session.category ?? 'study';
    this.editingAllowsLegacyLecture = session.category === 'lecture';
    this.editingSessionNote = session.note || '';
    this.editingSessionError = '';

    this.showEditSessionModal = true;
  }

  closeEditSessionModal(): void {
    if (this.savingSessionEdit) return;
    this.showEditSessionModal = false;
    this.editingSessionId = null;
  }

  changeEditingSessionDate(date: string): void {
    if (!this.editingSessionEndDate || this.editingSessionEndDate === this.editingSessionDate) this.editingSessionEndDate = date;
    this.editingSessionDate = date;
  }

  async saveSessionEdit(): Promise<void> {
    if (this.savingSessionEdit || !this.editingSessionId || !this.editingSessionStartTime || !this.editingSessionEndTime) return;
    if (this.editingSessionCategory !== 'study' && !this.storage.sessionCategoriesAvailable) return;

    const [year, month, day] = this.editingSessionDate.split('-').map(part => Number(part));
    const [endYear, endMonth, endDay] = (this.editingSessionEndDate || this.editingSessionDate).split('-').map(part => Number(part));
    const [startHour, startMin] = this.editingSessionStartTime.split(':').map(Number);
    const [endHour, endMin] = this.editingSessionEndTime.split(':').map(Number);

    const startDate = new Date(year, month - 1, day, startHour, startMin, 0, 0);
    const endDate = new Date(endYear, endMonth - 1, endDay, endHour, endMin, 0, 0);

    const durationSeconds = Math.round((endDate.getTime() - startDate.getTime()) / 1000);

    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return;

    const updates: Partial<StudySession> = {
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      duration: durationSeconds,
      topicId: this.editingSessionCategory === 'work' ? null : this.editingSessionTopicId || null,
      category: this.editingSessionCategory,
      note: this.editingSessionNote,
    };

    const editingSessionId = this.editingSessionId;
    this.savingSessionEdit = true;
    this.editingSessionError = '';
    try {
      await this.storage.updateSession(editingSessionId, updates);
      this.savingSessionEdit = false;
      this.closeEditSessionModal();
    } catch (error) {
      console.error('Error updating session:', error);
      this.editingSessionError = updates.category === 'lecture' && typeof error === 'object' && error !== null && 'code' in error && error.code === '23514'
        ? 'Bitte zuerst die Supabase-Migration für Vorlesungen ausführen.'
        : 'Die Sitzung konnte nicht gespeichert werden. Bitte versuche es erneut.';
    } finally {
      this.savingSessionEdit = false;
      this.scheduleViewUpdate();
    }
  }

  private formatTimeInput(date: Date): string {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private getLocalDateString(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  get liveTopicName(): string {
    return this.selectedCategory === 'work' ? 'Arbeit' : this.topics.find(t => t.id === this.selectedTopicId)?.name || 'No topic';
  }

  // ── Format helpers ─────────────────────────────────────────────────
  formatTime(secs: number): string {
    const h = String(Math.floor(secs / 3600)).padStart(2, '0');
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  formatHM(secs: number): string {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${h}h ${m}m`;
  }

  formatHMVerbose(secs: number): string {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${h}h ${m}min`;
  }

  topicColor(id: string | null): string {
    return this.topics.find(t => t.id === id)?.color ?? '#70708a';
  }

  topicName(id: string | null): string {
    return this.topics.find(t => t.id === id)?.name ?? 'No topic';
  }

  sessionDate(iso: string): string {
    return new Date(iso).toLocaleDateString(this.appLocale, {
      day: '2-digit',
      month: 'short',
      timeZone: this.appTimeZone,
    });
  }

  sessionTime(iso: string): string {
    return new Date(iso).toLocaleTimeString(this.appLocale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: this.appTimeZone,
    });
  }

  sessionStartTime(session: StudySession): string {
    const startMs = new Date(session.start).getTime();
    const endMs = new Date(session.end).getTime();

    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || session.duration <= 0) {
      return this.sessionTime(session.start);
    }

    const expectedStartMs = endMs - session.duration * 1000;
    const driftMs = Math.abs(startMs - expectedStartMs);

    // If stored start/end are inconsistent, derive start from end - duration.
    if (driftMs > this.sessionDriftToleranceMs) {
      return this.sessionTime(new Date(expectedStartMs).toISOString());
    }

    return this.sessionTime(session.start);
  }

  get sessionsCardTitle(): string {
    if (!this.selectedWeekDayIso) {
      return 'Sitzungen dieser Woche';
    }

    const selectedBar = this.weekBars.find(bar => bar.dateIso === this.selectedWeekDayIso);
    return selectedBar ? `Sitzungen · ${selectedBar.label}` : 'Sitzungen';
  }

  toggleWeekDayFilter(bar: DayBar): void {
    this.selectedWeekDayIso = this.selectedWeekDayIso === bar.dateIso ? null : bar.dateIso;
    this.refreshDisplayedSessions();
  }

  previousWeek(): void {
    this.selectedWeekOffset += 1;
    this.selectedWeekDayIso = null;
    this.refreshStats();
  }

  nextWeek(): void {
    if (!this.canGoNextWeek) {
      return;
    }

    this.selectedWeekOffset -= 1;
    this.selectedWeekDayIso = null;
    this.refreshStats();
  }

  get canGoNextWeek(): boolean {
    return this.selectedWeekOffset > 0;
  }

  clearWeekDayFilter(): void {
    this.selectedWeekDayIso = null;
    this.refreshDisplayedSessions();
  }

  isWeekDaySelected(bar: DayBar): boolean {
    return this.selectedWeekDayIso === bar.dateIso;
  }

  // ── Stats ──────────────────────────────────────────────────────────
  private refreshStats(): void {
    const sessions = this.storage.getSessions();
    const weekStart = this.getMondayForOffset(this.selectedWeekOffset);
    const weekEndExclusive = new Date(weekStart);
    weekEndExclusive.setDate(weekStart.getDate() + 7);
    const weekStartIso = this.toDateIsoInTimeZone(weekStart, this.appTimeZone);
    const weekEndExclusiveIso = this.toDateIsoInTimeZone(weekEndExclusive, this.appTimeZone);
    const lectureTopicIds = this.topics.filter(t => t.isLectureType).map(t => t.id);

    const weekSessions = sessions.filter(s => {
      const sessionDayIso = this.toDateIsoInTimeZone(s.start, this.appTimeZone);
      return sessionDayIso >= weekStartIso && sessionDayIso < weekEndExclusiveIso;
    });
    
    // Only count learning sessions for statistics (exclude lecture types)
    const learningOnlySessions = weekSessions.filter(s => s.category !== 'work' && !this.isLectureSession(s, lectureTopicIds));
    const weekSecs = learningOnlySessions.reduce((a, s) => a + s.duration, 0);
    this.statTotal = this.formatHM(weekSecs);
    const avgSecs = Math.round(weekSecs / 7);
    this.statAverage = this.formatHM(avgSecs);
    const lectureSecs = weekSessions.filter(s => this.isLectureSession(s, lectureTopicIds)).reduce((a, s) => a + s.duration, 0);
    this.statLectureTotal = this.formatHM(lectureSecs);
    const workSecs = weekSessions.filter(s => s.category === 'work').reduce((a, s) => a + s.duration, 0);
    this.statWorkTotal = this.formatHM(workSecs);
    this.statWeeklyAverage = this.formatHM(weekSecs + lectureSecs);
    this.statCombinedTotal = this.formatHM(weekSecs + lectureSecs + workSecs);
    this.hasWeeklyWork = workSecs > 0;
    this.selectedWeekLabel = this.buildWeekLabel(weekStart);
    this.weekBars = this.buildWeekBars(sessions, weekStart);
    this.recentSessions = weekSessions
      .slice()
      .sort((a, b) => new Date(b.end).getTime() - new Date(a.end).getTime())
      .slice(0, 5);
    this.refreshDisplayedSessions();
    this.scheduleViewUpdate();
  }

  private scheduleViewUpdate(): void {
    queueMicrotask(() => {
      const viewRef = this.cdr as ViewRef;
      if (!viewRef.destroyed) {
        this.cdr.detectChanges();
      }
    });
  }

  private getMondayForOffset(weekOffset: number): Date {
    const now = new Date();
    const d = new Date(now);
    d.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    d.setDate(d.getDate() - weekOffset * 7);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private buildWeekLabel(weekStart: Date): string {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const startLabel = weekStart.toLocaleDateString(this.appLocale, {
      day: '2-digit',
      month: '2-digit',
      timeZone: this.appTimeZone,
    });
    const endLabel = weekEnd.toLocaleDateString(this.appLocale, {
      day: '2-digit',
      month: '2-digit',
      timeZone: this.appTimeZone,
    });

    return `${startLabel} - ${endLabel}`;
  }

  private buildWeekBars(sessions: StudySession[], weekStart: Date): DayBar[] {
    const labels = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    const todayIso = this.toDateIsoInTimeZone(new Date(), this.appTimeZone);
    const lectureTopics = this.topics.filter(t => t.isLectureType).map(t => t.id);

    return labels.map((label, i) => {
      const day = new Date(weekStart);
      day.setDate(weekStart.getDate() + i);
      const dayIso = this.toDateIsoInTimeZone(day, this.appTimeZone);
      
      const daySessions = sessions.filter(s => this.toDateIsoInTimeZone(s.start, this.appTimeZone) === dayIso);
      
      const secsLearning = daySessions
        .filter(s => s.category !== 'work' && !this.isLectureSession(s, lectureTopics))
        .reduce((a, s) => a + s.duration, 0);
      
      const secsLecture = daySessions
        .filter(s => this.isLectureSession(s, lectureTopics))
        .reduce((a, s) => a + s.duration, 0);

      const secsWork = daySessions.filter(s => s.category === 'work').reduce((a, s) => a + s.duration, 0);
      return { label, secsLearning, secsLecture, secsWork, isToday: dayIso === todayIso, dateIso: dayIso };
    });
  }

  private isLectureSession(session: StudySession, lectureTopicIds: string[]): boolean {
    return session.category !== 'work' && (session.category === 'lecture' ||
      (session.topicId !== null && lectureTopicIds.includes(session.topicId)));
  }

  private refreshDisplayedSessions(): void {
    if (!this.selectedWeekDayIso) {
      this.displayedSessions = this.recentSessions;
      return;
    }

    this.displayedSessions = this.storage
      .getSessions()
      .filter(s => this.toDateIsoInTimeZone(s.start, this.appTimeZone) === this.selectedWeekDayIso)
      .sort((a, b) => new Date(b.end).getTime() - new Date(a.end).getTime());
  }

  private calculateWeeklyAverageSeconds(sessions: StudySession[]): number {
    if (sessions.length === 0) {
      return 0;
    }
    
    const weeklyTotals = new Map<string, number>();

    for (const session of sessions) {
      const weekKey = this.getWeekKeyInTimeZone(session.start);
      weeklyTotals.set(weekKey, (weeklyTotals.get(weekKey) ?? 0) + session.duration);
    }

    const totals = Array.from(weeklyTotals.values());
    if (totals.length === 0) {
      return 0;
    }
    const totalSeconds = totals.reduce((acc, value) => acc + value, 0);
    return Math.round(totalSeconds / totals.length);
  }

  private getWeekKeyInTimeZone(iso: string): string {
    const localIsoDate = this.toDateIsoInTimeZone(iso, this.appTimeZone);
    const [year, month, day] = localIsoDate.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - daysSinceMonday);

    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  private toDateIsoInTimeZone(value: string | Date, timeZone: string): string {
    const dateValue = value instanceof Date ? value : new Date(value);
    return dateValue.toLocaleDateString('sv-SE', { timeZone });
  }

  get maxBarSecs(): number {
    const maxPerBar = this.weekBars.map(b => b.secsLearning + b.secsLecture + b.secsWork);
    return Math.max(...maxPerBar, 1);
  }

  barHeight(secs: number): number {
    return Math.max(4, (secs / this.maxBarSecs) * 100);
  }

  learningPx(bar: DayBar): number {
    const total = bar.secsLearning + bar.secsLecture + bar.secsWork;
    if (total === 0) return 4;
    return (bar.secsLearning / total) * this.barHeight(total);
  }

  lecturePx(bar: DayBar): number {
    const total = bar.secsLearning + bar.secsLecture + bar.secsWork;
    if (total === 0) return 0;
    return (bar.secsLecture / total) * this.barHeight(total);
  }

  workPx(bar: DayBar): number {
    const total = bar.secsLearning + bar.secsLecture + bar.secsWork;
    return total === 0 ? 0 : (bar.secsWork / total) * this.barHeight(total);
  }

  private calcStreak(sessions: StudySession[]): number {
    let streak = 0;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 0; i < 365; i++) {
      const d = new Date(today); d.setDate(today.getDate() - i);
      const has = sessions.some(s => new Date(s.start).toDateString() === d.toDateString());
      if (has) streak++; else break;
    }
    return streak;
  }

}
