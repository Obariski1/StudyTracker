import { Injectable } from '@angular/core';
import { Topic } from '../models/topic.model';

export interface TopicGroup {
  label: string;
  topics: Topic[];
}

export const NO_SEMESTER_LABEL = 'Ohne Semester';

@Injectable({ providedIn: 'root' })
export class SemesterService {
  private readonly currentSemesterStorageKey = 'studyTracker.currentSemesterLabel';

  getSelectedSemester(): string {
    return localStorage.getItem(this.currentSemesterStorageKey) || 'auto';
  }

  setSelectedSemester(value: string): void {
    localStorage.setItem(this.currentSemesterStorageKey, value);
  }

  groupTopicsBySemester(topics: Topic[]): TopicGroup[] {
    const grouped = new Map<string, Topic[]>();

    for (const topic of topics) {
      const semester = topic.semester?.trim() || NO_SEMESTER_LABEL;
      const current = grouped.get(semester) ?? [];
      current.push(topic);
      grouped.set(semester, current);
    }

    return [...grouped.entries()]
      .sort(([a], [b]) => this.compareSemesterLabels(a, b))
      .map(([label, groupTopics]) => ({ label, topics: groupTopics }));
  }

  // Determines the active semester: the user's manual selection, or the most recent
  // semester found among the topics when set to "auto".
  getCurrentSemesterLabel(topics: Topic[]): string {
    const groups = this.groupTopicsBySemester(topics);
    const selected = this.getSelectedSemester();
    const labels = new Set(groups.map(group => group.label));

    if (selected !== 'auto' && labels.has(selected)) {
      return selected;
    }

    return this.detectCurrentSemesterLabel(groups);
  }

  splitTopicsByCurrentSemester(topics: Topic[]): { current: Topic[]; otherGroups: TopicGroup[] } {
    const currentLabel = this.getCurrentSemesterLabel(topics);
    const groups = this.groupTopicsBySemester(topics);

    const current = groups.find(g => g.label === currentLabel)?.topics ?? [];
    const otherGroups = groups.filter(g => g.label !== currentLabel);

    return { current, otherGroups };
  }

  semesterOrder(label: string): number {
    // Keep "Ohne Semester" at the very bottom, below any numbered semester.
    if (label === NO_SEMESTER_LABEL) {
      return -1;
    }

    const match = label.match(/\d+/);
    if (!match) {
      return -1;
    }

    return Number(match[0]);
  }

  private compareSemesterLabels(a: string, b: string): number {
    const aOrder = this.semesterOrder(a);
    const bOrder = this.semesterOrder(b);

    if (aOrder === bOrder) {
      return a.localeCompare(b, 'de');
    }

    return bOrder - aOrder;
  }

  private detectCurrentSemesterLabel(groups: TopicGroup[]): string {
    const semesterGroups = groups
      .filter(group => group.label !== NO_SEMESTER_LABEL)
      .map(group => ({ label: group.label, order: this.semesterOrder(group.label) }))
      .filter(group => Number.isFinite(group.order));

    if (semesterGroups.length === 0) {
      return groups[0]?.label ?? NO_SEMESTER_LABEL;
    }

    semesterGroups.sort((a, b) => a.order - b.order);
    return semesterGroups[semesterGroups.length - 1].label;
  }
}
