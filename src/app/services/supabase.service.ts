import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { SessionCategory, StudySession } from '../models/session.model';

const SESSIONS_PAGE_SIZE = 1000;

export interface SemesterSessionTotal {
  semester_label: string;
  session_count: number;
  total_seconds: number;
}

export interface TopicSessionTotal {
  topic_id: string;
  session_count: number;
  total_seconds: number;
}

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private supabase: SupabaseClient;
  sessionCategoriesAvailable = true;

  constructor() {
    this.supabase = createClient(
      environment.supabase.url,
      environment.supabase.anonKey
    );
  }

  getClient(): SupabaseClient {
    return this.supabase;
  }

  private normalizeSessionTimestamp(timestamp: string): string {
    if (/([zZ]|[+-]\d{2}:\d{2})$/.test(timestamp)) {
      return timestamp;
    }

    return `${timestamp}Z`;
  }

  // Topics
  async getTopics() {
    try {
      console.log('Supabase: Fetching topics...');
      const { data, error } = await this.supabase
        .from('topics')
        .select('id, name, desc, color, islecturetype, semester')
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('Supabase Error (getTopics):', error);
        throw error;
      }
      
      console.log('Supabase: Topics fetched:', data);
      return data?.map(t => ({
        id: t.id,
        name: t.name,
        desc: t.desc,
        color: t.color,
        isLectureType: !!(t.islecturetype),
        semester: t.semester ?? null,
      })) || [];
    } catch (error) {
      console.error('Supabase Exception (getTopics):', error);
      throw error;
    }
  }

  async addTopic(topic: any) {
    try {
      console.log('Supabase: Adding topic:', topic);
      const { data, error } = await this.supabase
        .from('topics')
        .insert([{
          name: topic.name,
          desc: topic.desc,
          color: topic.color,
          islecturetype: !!(topic.isLectureType),
          semester: topic.semester ?? null,
        }])
        .select();
      
      if (error) {
        console.error('Supabase Error (addTopic):', error);
        throw error;
      }
      
      console.log('Supabase: Topic added:', data);
      return data?.[0];
    } catch (error) {
      console.error('Supabase Exception (addTopic):', error);
      throw error;
    }
  }

  async updateTopic(id: string, topic: any) {
    try {
      const { data, error } = await this.supabase
        .from('topics')
        .update({
          name: topic.name,
          desc: topic.desc,
          color: topic.color,
          islecturetype: !!(topic.isLectureType),
          semester: topic.semester ?? null,
        })
        .eq('id', id)
        .select();
      
      if (error) {
        console.error('Supabase Error (updateTopic):', error);
        throw error;
      }
      
      return data?.[0];
    } catch (error) {
      console.error('Supabase Exception (updateTopic):', error);
      throw error;
    }
  }

  async deleteTopic(id: string) {
    const { error } = await this.supabase
      .from('topics')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  async getSemesterSessionTotals(): Promise<SemesterSessionTotal[]> {
    const { data, error } = await this.supabase.rpc('semester_session_totals');
    if (error) throw error;
    if (!data) throw new Error('Semester statistics were not returned.');
    return data;
  }

  async getSemesterTopicSessionTotals(label: string): Promise<TopicSessionTotal[]> {
    const totals: TopicSessionTotal[] = [];
    let offset = 0;
    let totalCount: number | null = null;
    while (totalCount === null || offset < totalCount) {
      const { data, error, count } = await this.supabase
        .rpc('semester_topic_session_totals', { p_semester_label: label }, { count: 'exact' })
        .order('topic_id')
        .range(offset, offset + SESSIONS_PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || count === null) throw new Error(`Topic statistics were not returned for ${label}.`);
      if (data.length === 0 && offset < count) {
        throw new Error(`Supabase returned an empty topic statistics page at offset ${offset} of ${count}.`);
      }
      totals.push(...data);
      totalCount = count;
      offset += data.length;
    }
    return totals;
  }

  // Sessions
  async getSessions() {
    try {
      console.log('Supabase: Fetching sessions...');
      type SessionRow = {
        id: string;
        topic_id: string | null;
        category?: SessionCategory | null;
        note: string;
        start: string;
        end: string;
        duration: number;
      };

      const sessions: SessionRow[] = [];
      let offset = 0;
      let totalCount: number | null = null;
      let includeCategory = true;

      while (totalCount === null || offset < totalCount) {
        const result = includeCategory
          ? await this.supabase
            .from('sessions')
            .select('id, topic_id, note, start, end, duration, category', { count: 'exact' })
            .order('start', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, offset + SESSIONS_PAGE_SIZE - 1)
          : await this.supabase
            .from('sessions')
            .select('id, topic_id, note, start, end, duration', { count: 'exact' })
            .order('start', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, offset + SESSIONS_PAGE_SIZE - 1);

        if (result.error) {
          if (includeCategory && result.error.code === '42703' && result.error.message.includes('sessions.category')) {
            this.sessionCategoriesAvailable = false;
            includeCategory = false;
            sessions.length = 0;
            offset = 0;
            totalCount = null;
            continue;
          }

          console.error('Supabase Error (getSessions):', result.error);
          throw result.error;
        }

        if (result.count === null) {
          throw new Error('Supabase did not return the exact session count.');
        }

        const page = result.data ?? [];
        if (page.length === 0 && offset < result.count) {
          throw new Error(`Supabase returned an empty session page at offset ${offset} of ${result.count}.`);
        }

        if (includeCategory) {
          sessions.push(...page);
        } else {
          sessions.push(...page.map(session => ({ ...session, category: 'study' as const })));
        }

        totalCount = result.count;
        offset += page.length;
      }
      
      this.sessionCategoriesAvailable = includeCategory;
      console.log('Supabase: Sessions fetched:', sessions.length);
      return sessions.map(s => ({
        id: s.id,
        topicId: s.topic_id,
        category: s.category ?? 'study',
        note: s.note,
        start: this.normalizeSessionTimestamp(s.start),
        end: this.normalizeSessionTimestamp(s.end),
        duration: s.duration
      })) || [];
    } catch (error) {
      console.error('Supabase Exception (getSessions):', error);
      throw error;
    }
  }

  async addSession(session: any) {
    try {
      if (!this.sessionCategoriesAvailable && session.category !== undefined && session.category !== 'study') {
        throw new Error('The session category migration is required for work and lecture sessions.');
      }
      console.log('Supabase: Adding session:', session);
      const { data, error } = await this.supabase
        .from('sessions')
        .insert([{
          id: session.id,
          topic_id: session.topicId,
          ...(this.sessionCategoriesAvailable ? { category: session.category ?? 'study' } : {}),
          note: session.note,
          start: session.start,
          end: session.end,
          duration: session.duration
        }])
        .select();
      
      if (error) {
        console.error('Supabase Error (addSession):', error);
        throw error;
      }
      
      console.log('Supabase: Session added:', data);
      return data?.[0];
    } catch (error) {
      console.error('Supabase Exception (addSession):', error);
      throw error;
    }
  }

  async updateSession(id: string, updates: Partial<StudySession>) {
    const payload: Record<string, string | number | null> = {};

    if (!this.sessionCategoriesAvailable && updates.category !== undefined && updates.category !== 'study') {
      throw new Error('The session category migration is required for work and lecture sessions.');
    }

    if (updates.topicId !== undefined) payload['topic_id'] = updates.topicId;
    if (this.sessionCategoriesAvailable && updates.category !== undefined) payload['category'] = updates.category;
    if (updates.note !== undefined) payload['note'] = updates.note;
    if (updates.start !== undefined) payload['start'] = updates.start;
    if (updates.end !== undefined) payload['end'] = updates.end;
    if (updates.duration !== undefined) payload['duration'] = updates.duration;

    if (Object.keys(payload).length === 0) {
      return null;
    }

    const { data, error } = await this.supabase
      .from('sessions')
      .update(payload)
      .eq('id', id)
      .select();

    if (error) throw error;
    if ((data?.length ?? 0) > 0) {
      return data?.[0];
    }

    // Some setups allow INSERT/DELETE but silently return 0 rows for UPDATE.
    // In that case we replace the row to persist edits instead of losing changes on reload.
    console.warn('Supabase: Session update returned 0 rows, applying replace fallback for id:', id);

    const { data: existing, error: existingError } = await this.supabase
      .from('sessions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (!existing) {
      return null;
    }

    const replacement = {
      id: existing.id,
      topic_id: Object.prototype.hasOwnProperty.call(payload, 'topic_id') ? payload['topic_id'] : existing.topic_id,
      ...(this.sessionCategoriesAvailable ? { category: Object.prototype.hasOwnProperty.call(payload, 'category') ? payload['category'] : existing['category'] } : {}),
      note: Object.prototype.hasOwnProperty.call(payload, 'note') ? payload['note'] : existing.note,
      start: Object.prototype.hasOwnProperty.call(payload, 'start') ? payload['start'] : existing.start,
      end: Object.prototype.hasOwnProperty.call(payload, 'end') ? payload['end'] : existing.end,
      duration: Object.prototype.hasOwnProperty.call(payload, 'duration') ? payload['duration'] : existing.duration,
    };

    const { error: deleteError } = await this.supabase
      .from('sessions')
      .delete()
      .eq('id', id);

    if (deleteError) throw deleteError;

    const { data: inserted, error: insertError } = await this.supabase
      .from('sessions')
      .insert([replacement])
      .select();

    if (insertError) {
      // Attempt to restore the original row if replace fails after delete.
      const { error: restoreError } = await this.supabase
        .from('sessions')
        .insert([existing]);

      if (restoreError) {
        console.error('Supabase: Failed to restore session after replace fallback error:', restoreError);
      }

      throw insertError;
    }

    return inserted?.[0];
  }

  async deleteSession(id: string) {
    const { error } = await this.supabase
      .from('sessions')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  // Authentication
  async signUp(email: string, password: string) {
    try {
      console.log('Supabase: Signing up user:', email);
      const { data, error } = await this.supabase.auth.signUp({
        email,
        password,
      });
      
      if (error) {
        console.error('Supabase Error (signUp):', error);
        throw error;
      }
      
      console.log('Supabase: User signed up:', data);
      return data;
    } catch (error) {
      console.error('Supabase Exception (signUp):', error);
      throw error;
    }
  }

  async signIn(email: string, password: string) {
    try {
      console.log('Supabase: Signing in user:', email);
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) {
        console.error('Supabase Error (signIn):', error);
        throw error;
      }
      
      console.log('Supabase: User signed in:', data);
      return data;
    } catch (error) {
      console.error('Supabase Exception (signIn):', error);
      throw error;
    }
  }

  async signOut() {
    try {
      console.log('Supabase: Signing out user');
      const { error } = await this.supabase.auth.signOut();
      
      if (error) {
        console.error('Supabase Error (signOut):', error);
        throw error;
      }
      
      console.log('Supabase: User signed out');
    } catch (error) {
      console.error('Supabase Exception (signOut):', error);
      throw error;
    }
  }

  async getCurrentUser() {
    try {
      // Prefer persisted session from local storage to keep users logged in on reload.
      const { data: sessionData, error: sessionError } = await this.supabase.auth.getSession();
      if (sessionError) {
        console.error('Supabase Error (getSession):', sessionError);
      }

      if (sessionData.session?.user) {
        return sessionData.session.user;
      }

      const { data, error } = await this.supabase.auth.getUser();
      if (error) {
        console.error('Supabase Error (getCurrentUser):', error);
        return null;
      }

      return data.user;
    } catch (error) {
      console.error('Supabase Exception (getCurrentUser):', error);
      return null;
    }
  }

  onAuthStateChange(callback: (user: any) => void) {
    return this.supabase.auth.onAuthStateChange((event, session) => {
      callback(session?.user || null);
    });
  }

}
