import { AppError } from '../errors.js';
import type { AuditRepository } from '../repositories/audit.repository.js';
import type { TrackedRepository } from '../repositories/tracked.repository.js';
import type { TrackedCreate, TrackedQuery, TrackedUpdate } from '../schemas/index.js';

export const trackedService = (repo: TrackedRepository, audit: AuditRepository) => ({
  async list(query: TrackedQuery) {
    const { items, total } = await repo.list(query);
    return { data: items, meta: { page: query.page, pageSize: query.pageSize, total } };
  },

  async create(game: TrackedCreate, username: string) {
    const created = await repo.create(game, username);
    if (!created) throw new AppError(409, 'GAME_EXISTS', 'This Steam app ID is already listed.');
    await audit.record(username, 'tracked_game_add', String(game.steamAppid), game);
    return created;
  },

  async update(steamAppid: number, changes: TrackedUpdate, username: string) {
    const updated = await repo.update(steamAppid, changes, username);
    if (!updated) throw new AppError(404, 'GAME_NOT_FOUND', 'Tracked game not found.');
    await audit.record(username, 'tracked_game_update', String(steamAppid), changes);
    return updated;
  },
});

export type TrackedService = ReturnType<typeof trackedService>;
