export type SessionCategory = 'study' | 'lecture' | 'work';

export interface StudySession {
  id: string;
  topicId: string | null;
  category?: SessionCategory;
  note: string;
  start: string;   // ISO string
  end: string;     // ISO string
  duration: number; // seconds
}
