import { AppError } from '../errors.js';
import type { AuditRepository } from '../repositories/audit.repository.js';
import type { AuthRepository } from '../repositories/auth.repository.js';
import type { Role } from '../schemas/index.js';
import { hashPassword, hashToken, newToken, verifyPassword } from '../security.js';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export interface SessionUser {
  username: string;
  role: Role;
}

export function authService(repo: AuthRepository, audit: AuditRepository, ttlHours: number) {
  // Giới hạn đăng nhập sai, giữ trong bộ nhớ (đủ cho 1 instance).
  const failures = new Map<string, { count: number; resetAt: number }>();
  // So với hash giả khi user không tồn tại để thời gian phản hồi như nhau.
  const dummyHash = hashPassword(newToken());

  return {
    async login(username: string, password: string, ip: string) {
      const key = `${ip}|${username.toLowerCase()}`;
      const now = Date.now();
      for (const [k, v] of failures) if (v.resetAt <= now) failures.delete(k);
      const entry = failures.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };
      if (entry.count >= MAX_FAILURES) {
        throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts. Try again later.');
      }
      // Tăng trước khi await để các request song song không vượt giới hạn.
      entry.count += 1;
      failures.set(key, entry);

      const user = await repo.findUser(username);
      const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
      if (!user || !user.isActive || !valid) {
        await audit.record(username, 'login_failed', undefined, { ip });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Wrong username or password.');
      }

      failures.delete(key);
      const token = newToken();
      const maxAgeMs = ttlHours * 3600 * 1000;
      await repo.deleteExpiredSessions();
      await repo.createSession(hashToken(token), user.userId, new Date(now + maxAgeMs));
      await audit.record(user.username, 'login', undefined, { ip });
      return { token, maxAgeMs, user: { username: user.username, role: user.role as Role } };
    },

    async authenticate(token: string): Promise<SessionUser | undefined> {
      const user = await repo.findSessionUser(hashToken(token));
      return user && { username: user.username, role: user.role as Role };
    },

    async logout(token: string) {
      await repo.deleteSession(hashToken(token));
    },
  };
}

export type AuthService = ReturnType<typeof authService>;
