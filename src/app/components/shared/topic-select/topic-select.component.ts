import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Topic } from '../../../models/topic.model';
import { TopicGroup } from '../../../services/semester.service';

@Component({
  selector: 'app-topic-select',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="topic-select" [class.disabled]="disabled">
      <button
        type="button"
        class="topic-select-trigger form-control"
        [class.placeholder]="!value"
        [disabled]="disabled"
        [attr.aria-label]="selectedTopicName ? ariaLabel + ': ' + selectedTopicName : ariaLabel"
        (click)="toggleOpen($event)">
        <span>{{ selectedTopicName || placeholder }}</span>
        <span class="topic-select-arrow" [class.open]="open">▾</span>
      </button>

      <div class="topic-select-panel" *ngIf="open">
        <div class="topic-select-option" [class.selected]="!value" (click)="selectTopic('')">
          &nbsp;
        </div>

        <div
          *ngFor="let t of currentTopics"
          class="topic-select-option"
          [class.selected]="t.id === value"
          (click)="selectTopic(t.id)">
          {{ t.name }}
        </div>

        <div class="topic-select-group" *ngFor="let group of otherGroups">
          <div class="topic-select-group-header" (click)="toggleGroup(group.label)">
            <span>{{ group.label }}</span>
            <span class="topic-select-arrow" [class.open]="isGroupOpen(group.label)">▾</span>
          </div>

          <div class="topic-select-group-items" *ngIf="isGroupOpen(group.label)">
            <div
              *ngFor="let t of group.topics"
              class="topic-select-option"
              [class.selected]="t.id === value"
              (click)="selectTopic(t.id)">
              {{ t.name }}
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .topic-select {
      position: relative;
    }

    .topic-select.disabled {
      opacity: .5;
      pointer-events: none;
    }

    .topic-select-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      text-align: left;
    }

    .topic-select-arrow {
      transition: transform .15s ease;
      color: var(--muted);
      font-size: 12px;
      margin-left: 8px;
    }

    .topic-select-arrow.open {
      transform: rotate(180deg);
    }

    .topic-select-panel {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 50;
      max-height: 280px;
      overflow-y: auto;
      background: var(--surface2);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0,0,0,.25);
      padding: 4px;
    }

    .topic-select-option {
      padding: 8px 10px;
      border-radius: 6px;
      font-size: 14px;
      color: var(--text);
      cursor: pointer;
    }

    .topic-select-option:hover {
      background: var(--border);
    }

    .topic-select-option.selected {
      background: var(--accent2);
      color: white;
    }

    .topic-select-group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: var(--muted);
      cursor: pointer;
      border-radius: 6px;
    }

    .topic-select-group-header:hover {
      background: var(--border);
    }

    .topic-select-group-items {
      padding-left: 8px;
    }
  `],
})
export class TopicSelectComponent {
  @Input() currentTopics: Topic[] = [];
  @Input() otherGroups: TopicGroup[] = [];
  @Input() value = '';
  @Input() disabled = false;
  @Input() placeholder = '';
  @Input() ariaLabel = 'Thema';

  @Output() valueChange = new EventEmitter<string>();

  open = false;
  private openGroups = new Set<string>();

  constructor(private elementRef: ElementRef<HTMLElement>) {}

  get selectedTopicName(): string {
    const all = [...this.currentTopics, ...this.otherGroups.flatMap(g => g.topics)];
    return all.find(t => t.id === this.value)?.name ?? '';
  }

  toggleOpen(event: MouseEvent): void {
    event.stopPropagation();
    if (this.disabled) return;
    this.open = !this.open;
  }

  toggleGroup(label: string): void {
    if (this.openGroups.has(label)) {
      this.openGroups.delete(label);
    } else {
      this.openGroups.add(label);
    }
  }

  isGroupOpen(label: string): boolean {
    return this.openGroups.has(label);
  }

  selectTopic(id: string): void {
    this.value = id;
    this.valueChange.emit(id);
    this.open = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target as Node)) {
      this.open = false;
    }
  }
}
