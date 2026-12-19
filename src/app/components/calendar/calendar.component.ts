import { ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { Topic } from '../../models/topic.model';
import { SessionCategory, StudySession } from '../../models/session.model';

export interface CalDay {
  date: Date;
  otherMonth: boolean;
  isToday: boolean;
  sessions: StudySession[];
}

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './calendar.component.html',
})
export class CalendarComponent implements OnInit, OnDestroy {
  calDate = new Date();
  topics: Topic[] = [];
  allSessions: StudySession[] = [];
  activeFilters = new Set<string>();
  days: CalDay[] = [];
  selectedDay: CalDay | null = null;
  weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  
  // Delete confirmation modal
  showDeleteConfirm = false;
  deleteConfirmId: string | null = null;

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

  private subs = new Subscription();
  private readonly appLocale = 'de-CH';
  private readonly appTimeZone = 'Europe/Berlin';
  private readonly sessionDriftToleranceMs = 2 * 60 * 1000;

  constructor(public storage: StorageService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    void this.storage.ensureSessionsLoaded();
    this.subs.add(this.storage.topics$.subscribe(t => { this.topics = t; this.buildGrid(); this.cdr.markForCheck(); }));
    this.subs.add(this.storage.sessions$.subscribe(s => { this.allSessions = s; this.buildGrid(); this.cdr.markForCheck(); }));
  }

  ngOnDestroy(): void { this.subs.unsubscribe(); }

  get calTitle(): string {
    return this.calDate.toLocaleDateString(this.appLocale, {
      month: 'long',
      year: 'numeric',
      timeZone: this.appTimeZone,
    });
  }

  get recentTopics(): Topic[] {
    const now = new Date();
    const startOfWindow = new Date(now);
    startOfWindow.setHours(0, 0, 0, 0);
    startOfWindow.setDate(startOfWindow.getDate() - 6);
    const recentTopicIds = new Set(this.allSessions
      .filter(session => {
        const start = new Date(session.start).getTime();
        return session.topicId !== null && start >= startOfWindow.getTime() && start <= now.getTime();
      })
      .map(session => session.topicId));
    return this.topics.filter(topic => recentTopicIds.has(topic.id));
  }

  prev(): void { this.calDate = new Date(this.calDate.getFullYear(), this.calDate.getMonth() - 1, 1); this.buildGrid(); }
  next(): void { this.calDate = new Date(this.calDate.getFullYear(), this.calDate.getMonth() + 1, 1); this.buildGrid(); }
  today(): void { this.calDate = new Date(); this.buildGrid(); }

  toggleFilter(id: string | null): void {
    if (id === null) { this.activeFilters.clear(); }
    else {
      if (this.activeFilters.has(id)) this.activeFilters.delete(id);
      else this.activeFilters.add(id);
    }
    this.buildGrid();
    if (this.selectedDay) {
      const updated = this.days.find(d => d.date.toDateString() === this.selectedDay!.date.toDateString());
      this.selectedDay = updated ?? null;
    }
  }

  isFilterActive(id: string | null): boolean {
    return id === null ? this.activeFilters.size === 0 : this.activeFilters.has(id);
  }

  topicFilterStyle(t: Topic): object {
    if (this.activeFilters.has(t.id)) {
      return { background: t.color + '22', 'border-color': t.color, color: t.color };
    }
    return {};
  }

  private filteredSessions(): StudySession[] {
    if (this.activeFilters.size === 0) return this.allSessions;
    return this.allSessions.filter(s => s.topicId && this.activeFilters.has(s.topicId));
  }

  private buildGrid(): void {
    const availableTopicIds = new Set(this.recentTopics.map(topic => topic.id));
    for (const id of this.activeFilters) {
      if (!availableTopicIds.has(id)) this.activeFilters.delete(id);
    }
    const y = this.calDate.getFullYear(), m = this.calDate.getMonth();
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const offset = (first.getDay() + 6) % 7;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sessions = this.filteredSessions();

    const cells: CalDay[] = [];
    for (let i = 0; i < offset; i++) {
      const d = new Date(y, m, 1 - (offset - i));
      cells.push(this.makeDay(d, true, today, sessions));
    }
    for (let d = 1; d <= last.getDate(); d++) {
      cells.push(this.makeDay(new Date(y, m, d), false, today, sessions));
    }
    while (cells.length % 7 !== 0) {
      const d = new Date(y, m + 1, cells.length - last.getDate() - offset + 1);
      cells.push(this.makeDay(d, true, today, sessions));
    }
    this.days = cells;

    if (this.selectedDay) {
      const updated = this.days.find(d => d.date.getTime() === this.selectedDay!.date.getTime());
      this.selectedDay = updated ?? null;
    }
  }

  private makeDay(
    date: Date,
    otherMonth: boolean,
    today: Date,
    sessions: StudySession[]
  ): CalDay {
    date.setHours(0, 0, 0, 0);

    return {
      date,
      otherMonth,
      isToday: date.getTime() === today.getTime(),
      sessions: sessions.filter(s => {
        const sd = new Date(s.start); sd.setHours(0, 0, 0, 0);
        return sd.getTime() === date.getTime();
      }),
    };
  }

  selectDay(day: CalDay): void { this.selectedDay = day; }

  isSelected(day: CalDay): boolean {
    return !!this.selectedDay && this.selectedDay.date.getTime() === day.date.getTime();
  }

  topicColor(id: string | null): string {
    return this.topics.find(t => t.id === id)?.color ?? '#70708a';
  }

  topicName(id: string | null): string {
    return this.topics.find(t => t.id === id)?.name ?? 'No topic';
  }

  formatHM(secs: number): string {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${h}h ${m}m`;
  }

  sessionTimeRange(s: StudySession): string {
    const startIso = this.normalizedSessionStartIso(s);
    return `${this.formatSessionTime(startIso)} – ${this.formatSessionTime(s.end)}`;
  }

  private formatSessionTime(iso: string): string {
    return new Date(iso).toLocaleTimeString(this.appLocale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: this.appTimeZone,
    });
  }

  private normalizedSessionStartIso(session: StudySession): string {
    const startMs = new Date(session.start).getTime();
    const endMs = new Date(session.end).getTime();

    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || session.duration <= 0) {
      return session.start;
    }

    const expectedStartMs = endMs - session.duration * 1000;
    const driftMs = Math.abs(startMs - expectedStartMs);

    if (driftMs > this.sessionDriftToleranceMs) {
      return new Date(expectedStartMs).toISOString();
    }

    return session.start;
  }

  get selectedDayTitle(): string {
    if (!this.selectedDay) return 'Wähle einen Tag aus, um Einträge zu sehen';
    return this.selectedDay.date.toLocaleDateString(this.appLocale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: this.appTimeZone,
    });
  }

  deleteSession(id: string): void {
    this.deleteConfirmId = id;
    this.showDeleteConfirm = true;
  }

  async confirmDelete(): Promise<void> {
    if (!this.deleteConfirmId) return;

    const deletingId = this.deleteConfirmId;
    const selectedDayTime = this.selectedDay?.date.getTime() ?? null;

    this.allSessions = this.allSessions.filter(s => s.id !== deletingId);
    this.buildGrid();
    this.restoreSelectedDay(selectedDayTime);
    this.cancelDelete();

    try {
      await this.storage.deleteSession(deletingId);
    } catch (error) {
      console.error('Delete failed in calendar:', error);
    }
  }

  private restoreSelectedDay(selectedDayTime: number | null): void {
    if (selectedDayTime === null) {
      this.selectedDay = null;
      return;
    }

    this.selectedDay = this.days.find(d => d.date.getTime() === selectedDayTime) ?? null;
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleteConfirmId = null;
  }

  editSession(session: StudySession): void {
    const startDate = new Date(session.start);
    const endDate = new Date(session.end);

    this.editingSessionId = session.id;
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
      this.cdr.markForCheck();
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

}
