import { describe, expect, it, vi } from 'vitest';
import { SupabaseService } from './supabase.service';

describe('SupabaseService session categories', () => {
  it('loads existing sessions when the category migration is missing', async () => {
    const row = { id: '1', topic_id: null, note: '', start: '2026-12-16T09:00:00Z', end: '2026-12-16T10:00:00Z', duration: 3600 };
    const order = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { code: '42703', message: 'column sessions.category does not exist' } })
      .mockResolvedValueOnce({ data: [row], error: null });
    const select = vi.fn().mockReturnValue({ order });
    const service: SupabaseService = Object.assign(Object.create(SupabaseService.prototype), {
      supabase: { from: vi.fn().mockReturnValue({ select }) },
    });

    const sessions = await service.getSessions();

    expect(sessions).toEqual([expect.objectContaining({ id: '1', category: 'study' })]);
    expect(service.sessionCategoriesAvailable).toBe(false);
    expect(select).toHaveBeenCalledTimes(2);
  });

  it('writes and reads the work category', async () => {
    const row = { id: '1', topic_id: null, category: 'work', note: '', start: '2026-12-16T09:00:00Z', end: '2026-12-16T10:00:00Z', duration: 3600 };
    const insert = vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue({ data: [row], error: null }) });
    const select = vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [row], error: null }) });
    const service: SupabaseService = Object.assign(Object.create(SupabaseService.prototype), {
      supabase: { from: vi.fn().mockReturnValue({ insert, select }) },
    });

    const sessions = await service.getSessions();
    expect(sessions[0].category).toBe('work');
    await service.addSession(sessions[0]);
    expect(insert).toHaveBeenCalledWith([expect.objectContaining({ category: 'work', topic_id: null })]);
  });

  it('preserves the category when the update fallback replaces a row', async () => {
    const row = { id: '1', topic_id: null, category: 'work', note: '', start: '2026-12-16T09:00:00Z', end: '2026-12-16T10:00:00Z', duration: 3600 };
    const insert = vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue({ data: [row], error: null }) });
    const table = {
      update: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue({ data: [], error: null }) }) }),
      select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }) }) }),
      delete: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
      insert,
    };
    const service: SupabaseService = Object.assign(Object.create(SupabaseService.prototype), { sessionCategoriesAvailable: true, supabase: { from: vi.fn().mockReturnValue(table) } });

    await service.updateSession('1', { note: 'Updated' });

    expect(insert).toHaveBeenCalledWith([expect.objectContaining({ category: 'work', note: 'Updated' })]);
  });

  it('saves study sessions without the category column on a legacy database', async () => {
    const insert = vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue({ data: [], error: null }) });
    const update = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue({ data: [{ id: '1' }], error: null }) }) });
    const service: SupabaseService = Object.assign(Object.create(SupabaseService.prototype), {
      sessionCategoriesAvailable: false,
      supabase: { from: vi.fn().mockReturnValue({ insert, update }) },
    });

    await service.addSession({ id: '1', topicId: null, category: 'study', note: '', start: '', end: '', duration: 3600 });
    expect(insert.mock.calls[0][0][0]).not.toHaveProperty('category');
    await service.updateSession('1', { category: 'study', note: 'Updated' });
    expect(update).toHaveBeenCalledWith({ note: 'Updated' });
    await expect(service.addSession({ category: 'work' })).rejects.toThrow('migration');
    await expect(service.addSession({ category: 'lecture' })).rejects.toThrow('migration');
  });
});