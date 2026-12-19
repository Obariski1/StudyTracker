import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from './storage.service';

describe('lazy session loading', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads topics first and fetches sessions only when requested', async () => {
    const supabase = {
      getTopics: vi.fn().mockResolvedValue([]),
      getSessions: vi.fn().mockResolvedValue([]),
    };
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const storage = TestBed.runInInjectionContext(() => new StorageService(supabase as never));

    await vi.waitFor(() => expect(supabase.getTopics).toHaveBeenCalledOnce());
    expect(supabase.getSessions).not.toHaveBeenCalled();

    await Promise.all([storage.ensureSessionsLoaded(), storage.ensureSessionsLoaded()]);
    await storage.ensureSessionsLoaded();
    expect(supabase.getSessions).toHaveBeenCalledOnce();
  });
});
