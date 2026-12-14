import { z } from 'zod';

export const ROLES = ['viewer', 'operator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

const trackingGroup = z.enum(['top_reviews', 'new_release']);
const appid = z.coerce.number().int().positive().max(2_147_483_647);
const gameName = z.string().trim().min(1).max(200);

export const loginBody = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

export const runsQuery = z.object({
  ...paging,
  status: z.enum(['running', 'success', 'success_with_errors', 'failed']).optional(),
  flow: z.string().max(100).optional(),
});

export const runParams = z.object({ runId: z.uuid() });

export const trackedQuery = z.object({
  ...paging,
  search: z.string().trim().max(100).optional(),
  active: z.enum(['true', 'false']).optional(),
});

export const trackedParams = z.object({ appid });

export const trackedCreate = z.object({ steamAppid: appid, name: gameName, trackingGroup });

export const trackedUpdate = z
  .object({ name: gameName, trackingGroup, isActive: z.boolean() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const pageQuery = z.object(paging);

export type RunsQuery = z.infer<typeof runsQuery>;
export type TrackedQuery = z.infer<typeof trackedQuery>;
export type TrackedCreate = z.infer<typeof trackedCreate>;
export type TrackedUpdate = z.infer<typeof trackedUpdate>;
