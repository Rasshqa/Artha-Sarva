import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { ensureMigrated } from "@/db/migrate";
import { query } from "@/db/pool";
import type { AuthUser, UserRole } from "@/types/domain";
import {
  AuthError,
  type AuthAdapter,
  type AuthSessionResult,
  type SignInInput,
  type SignUpInput,
} from "./auth-adapter";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function mapUserRow(row: {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
}): AuthUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
  };
}

export class PostgresAuthAdapter implements AuthAdapter {
  readonly provider = "POSTGRES" as const;

  async signUp(input: SignUpInput): Promise<AuthSessionResult> {
    await ensureMigrated();
    const email = normalizeEmail(input.email);
    const fullName = input.fullName.trim();
    const passwordHash = hashPassword(input.password);

    let user: AuthUser;
    try {
      const insertRes = await query<{
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
      }>(
        `INSERT INTO app_users (email, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, full_name, role`,
        [email, passwordHash, fullName, input.role],
      );
      user = mapUserRow(insertRes.rows[0]);
    } catch (error) {
      const pgCode =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: unknown }).code
          : undefined;
      if (pgCode === "23505") {
        throw new AuthError("Email sudah terdaftar. Silakan masuk.", 409);
      }
      throw error;
    }

    return this.createSession(user);
  }

  async signIn(input: SignInInput): Promise<AuthSessionResult> {
    await ensureMigrated();
    const email = normalizeEmail(input.email);
    const res = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: UserRole;
    }>(
      `SELECT id, email, password_hash, full_name, role
       FROM app_users
       WHERE email = $1
       LIMIT 1`,
      [email],
    );

    const row = res.rows[0];
    if (!row || !verifyPassword(input.password, row.password_hash)) {
      throw new AuthError("Email atau kata sandi tidak cocok.", 401);
    }

    return this.createSession(mapUserRow(row));
  }

  async getUserByToken(token: string): Promise<AuthUser | null> {
    if (!token) return null;
    await ensureMigrated();
    const tokenHash = hashToken(token);
    const res = await query<{
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
    }>(
      `SELECT u.id, u.email, u.full_name, u.role
       FROM app_sessions s
       INNER JOIN app_users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()
       LIMIT 1`,
      [tokenHash],
    );
    const row = res.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async signOut(token: string): Promise<void> {
    if (!token) return;
    await ensureMigrated();
    await query("DELETE FROM app_sessions WHERE token_hash = $1", [
      hashToken(token),
    ]);
  }

  private async createSession(user: AuthUser): Promise<AuthSessionResult> {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await query(
      `INSERT INTO app_sessions (token_hash, user_id, expires_at)
       VALUES ($1, $2, $3)`,
      [hashToken(token), user.id, expiresAt.toISOString()],
    );
    return { user, token, expiresAt };
  }
}
