import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { TodosService } from '../../services/todos.service';
import { SemesterService, TopicGroup, NO_SEMESTER_LABEL } from '../../services/semester.service';
import { Topic } from '../../models/topic.model';
import { StudySession } from '../../models/session.model';
import { Todo } from '../../models/todo.model';
import { TopicModalComponent } from '../shared/topic-modal/topic-modal.component';

@Component({
  selector: 'app-topics',
  standalone: true,
  imports: [CommonModule, FormsModule, TopicModalComponent],
  templateUrl: './topics.component.html',
})
export class TopicsComponent implements OnInit, OnDestroy {
  topics: Topic[] = [];
  sessions: StudySession[] = [];
  todos: Todo[] = [];
  showModal = false;
  editingTopic: Topic | null = null;
  currentSemesterLabel = NO_SEMESTER_LABEL;
  selectedCurrentSemester = 'auto';

  private openSemesters = new Set<string>();

  private subs = new Subscription();

  constructor(
    private storage: StorageService,
    private todosService: TodosService,
    private semesterService: SemesterService
  ) {}

  ngOnInit(): void {
    this.selectedCurrentSemester = this.semesterService.getSelectedSemester();

    this.subs.add(this.storage.topics$.subscribe(t => {
      this.topics = t;
      this.syncSemesterFolders();
    }));
    this.subs.add(this.storage.sessions$.subscribe(s => (this.sessions = s)));
    this.subs.add(this.todosService.todos$.subscribe(t => (this.todos = t)));
  }

  ngOnDestroy(): void { this.subs.unsubscribe(); }

  get currentSemesterChoices(): string[] {
    return this.topicGroups.map(group => group.label);
  }

  get topicGroups(): TopicGroup[] {
    return this.semesterService.groupTopicsBySemester(this.topics);
  }

  semesterSessionCount(label: string): number {
    const topicIds = this.topicIdsForSemester(label);
    return this.sessions.filter(session => session.topicId !== null && topicIds.has(session.topicId)).length;
  }

  semesterTodoCount(label: string): number {
    const topicIds = this.topicIdsForSemester(label);
    return this.todos.filter(todo => todo.topicId !== null && topicIds.has(todo.topicId)).length;
  }

  semesterTotalTime(label: string): string {
    const topicIds = this.topicIdsForSemester(label);
    const secs = this.sessions
      .filter(session => session.topicId !== null && topicIds.has(session.topicId))
      .reduce((acc, session) => acc + session.duration, 0);

    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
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

  deleteTopic(t: Topic): void {
    if (!confirm(`Delete topic "${t.name}"? Sessions will be kept but unlinked.`)) return;
    this.storage.deleteTopic(t.id);
  }

  sessionCount(topicId: string): number {
    return this.sessions.filter(s => s.topicId === topicId).length;
  }

  todoCount(topicId: string): number {
    return this.todos.filter(t => t.topicId === topicId).length;
  }

  totalTime(topicId: string): string {
    const secs = this.sessions
      .filter(s => s.topicId === topicId)
      .reduce((a, s) => a + s.duration, 0);
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  private topicIdsForSemester(label: string): Set<string> {
    const topicIds = this.topics
      .filter(topic => (topic.semester?.trim() || NO_SEMESTER_LABEL) === label)
      .map(topic => topic.id);

    return new Set(topicIds);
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
  }
}
