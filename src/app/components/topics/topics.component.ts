import { ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { SemesterService, TopicGroup, NO_SEMESTER_LABEL } from '../../services/semester.service';
import { Topic } from '../../models/topic.model';
import { TopicModalComponent } from '../shared/topic-modal/topic-modal.component';
import { SemesterSessionTotal, SupabaseService, TopicSessionTotal } from '../../services/supabase.service';

@Component({
  selector: 'app-topics',
  standalone: true,
  imports: [CommonModule, FormsModule, TopicModalComponent],
  templateUrl: './topics.component.html',
})
export class TopicsComponent implements OnInit, OnDestroy {
  topics: Topic[] = [];
  showModal = false;
  editingTopic: Topic | null = null;
  currentSemesterLabel = NO_SEMESTER_LABEL;
  selectedCurrentSemester = 'auto';
  semesterTotalsLoading = true;
  semesterTotalsError = false;
  loadingSemesters = new Set<string>();
  failedSemesters = new Set<string>();

  private openSemesters = new Set<string>();
  private semesterTotals = new Map<string, SemesterSessionTotal>();
  private topicTotals = new Map<string, Map<string, TopicSessionTotal>>();
  private statisticsGeneration = 0;
  private destroyed = false;
  private subs = new Subscription();

  constructor(
    private storage: StorageService,
    private semesterService: SemesterService,
    private supabase: SupabaseService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.selectedCurrentSemester = this.semesterService.getSelectedSemester();
    void this.refreshStatistics();

    this.subs.add(this.storage.topics$.subscribe(t => {
      this.topics = t;
      this.syncSemesterFolders();
    }));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subs.unsubscribe();
  }

  get currentSemesterChoices(): string[] {
    return this.topicGroups.map(group => group.label);
  }

  get topicGroups(): TopicGroup[] {
    return this.semesterService.groupTopicsBySemester(this.topics);
  }

  semesterSessionCount(label: string): string {
    if (this.semesterTotalsLoading) return '…';
    if (this.semesterTotalsError) return '–';
    return String(this.semesterTotals.get(label)?.session_count ?? 0);
  }

  semesterTotalTime(label: string): string {
    if (this.semesterTotalsLoading) return '…';
    if (this.semesterTotalsError) return '–';
    return this.formatDuration(this.semesterTotals.get(label)?.total_seconds ?? 0);
  }

  openModal(topic?: Topic): void {
    this.editingTopic = topic ?? null;
    this.showModal = true;
  }

  toggleSemester(label: string): void {
    if (this.openSemesters.has(label)) {
      this.openSemesters.delete(label);
      return;
    }

    this.openSemesters.add(label);
    void this.loadTopicTotals(label);
  }

  isSemesterOpen(label: string): boolean {
    return this.openSemesters.has(label);
  }

  isCurrentSemester(label: string): boolean {
    return label === this.currentSemesterLabel;
  }

  setCurrentSemesterSelection(value: string): void {
    this.selectedCurrentSemester = value;
    this.semesterService.setSelectedSemester(value);
    this.syncSemesterFolders();
  }

  closeModal(): void { this.showModal = false; this.editingTopic = null; }

  onTopicSaved(): void {
    this.closeModal();
    void this.refreshStatistics();
  }

  async deleteTopic(t: Topic): Promise<void> {
    if (!confirm(`Delete topic "${t.name}"? Sessions will be kept but unlinked.`)) return;
    await this.storage.deleteTopic(t.id);
    await this.refreshStatistics();
  }

  sessionCount(label: string, topicId: string): number {
    return this.topicTotals.get(label)?.get(topicId)?.session_count ?? 0;
  }

  totalTime(label: string, topicId: string): string {
    return this.formatDuration(this.topicTotals.get(label)?.get(topicId)?.total_seconds ?? 0);
  }

  hasTopicTotals(label: string): boolean {
    return this.topicTotals.has(label);
  }

  async refreshStatistics(): Promise<void> {
    const generation = ++this.statisticsGeneration;
    this.semesterTotalsLoading = true;
    this.semesterTotalsError = false;
    this.topicTotals.clear();
    this.loadingSemesters.clear();
    this.failedSemesters.clear();

    for (const label of this.openSemesters) {
      void this.loadTopicTotals(label);
    }

    try {
      const totals = await this.supabase.getSemesterSessionTotals();
      if (this.destroyed || generation !== this.statisticsGeneration) return;
      this.semesterTotals = new Map(totals.map(total => [total.semester_label, total]));
    } catch (error) {
      console.error('Failed to load semester statistics:', error);
      if (this.destroyed || generation !== this.statisticsGeneration) return;
      this.semesterTotalsError = true;
    } finally {
      if (!this.destroyed && generation === this.statisticsGeneration) {
        this.semesterTotalsLoading = false;
        this.cdr.markForCheck();
      }
    }
  }

  async loadTopicTotals(label: string): Promise<void> {
    if (this.topicTotals.has(label) || this.loadingSemesters.has(label)) return;
    const generation = this.statisticsGeneration;
    this.loadingSemesters.add(label);
    this.failedSemesters.delete(label);

    try {
      const totals = await this.supabase.getSemesterTopicSessionTotals(label);
      if (this.destroyed || generation !== this.statisticsGeneration) return;
      this.topicTotals.set(label, new Map(totals.map(total => [total.topic_id, total])));
    } catch (error) {
      console.error('Failed to load topic statistics:', error);
      if (this.destroyed || generation !== this.statisticsGeneration) return;
      this.failedSemesters.add(label);
    } finally {
      if (!this.destroyed && generation === this.statisticsGeneration) {
        this.loadingSemesters.delete(label);
        this.cdr.markForCheck();
      }
    }
  }

  private formatDuration(secs: number): string {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  private syncSemesterFolders(): void {
    const labels = new Set(this.topicGroups.map(group => group.label));

    for (const openLabel of [...this.openSemesters]) {
      if (!labels.has(openLabel)) {
        this.openSemesters.delete(openLabel);
      }
    }

    if (this.selectedCurrentSemester !== 'auto' && !labels.has(this.selectedCurrentSemester)) {
      this.selectedCurrentSemester = 'auto';
      this.semesterService.setSelectedSemester('auto');
    }

    this.currentSemesterLabel = this.semesterService.getCurrentSemesterLabel(this.topics);
    this.openSemesters.add(this.currentSemesterLabel);
    if (labels.has(this.currentSemesterLabel)) {
      void this.loadTopicTotals(this.currentSemesterLabel);
    }
  }
}
