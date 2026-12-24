import { z } from "zod";
import type { AuthUser, UserRole } from "@/types/domain";
import { PostgresAuthAdapter } from "./postgres-auth-adapter";
import {
  SupabaseAuthAdapter,
  isSupabaseAuthConfigured,
} from "./supabase-auth-adapter";

export const DEMO_ACTOR_LABEL = "Akuntan (Demo)";

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(100, "Nama lengkap maksimal 100 karakter"),
  email: z.string().trim().email("Format email tidak valid").max(160),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter")
    .max(128, "Kata sandi maksimal 128 karakter"),
  role: z.enum(["PEMILIK_UMKM", "AKUNTAN_KJA"]),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid").max(160),
  password: z.string().min(1, "Kata sandi wajib diisi").max(128),
});

export type SignUpInput = z.infer<typeof registerSchema>;
export type SignInInput = z.infer<typeof loginSchema>;

export interface AuthSessionResult {
  user: AuthUser;
  token: string;
  refreshToken?: string;
  expiresAt: Date;
}

export interface AuthAdapter {
  readonly provider: "SUPABASE" | "POSTGRES";
  signUp(input: SignUpInput): Promise<AuthSessionResult>;
  signIn(input: SignInInput): Promise<AuthSessionResult>;
  getUserByToken(token: string): Promise<AuthUser | null>;
  signOut(token: string): Promise<void>;
}

export function formatRoleLabel(role: UserRole): string {
  return role === "AKUNTAN_KJA" ? "Akuntan KJA" : "Pemilik UMKM";
}

export function formatActorLabel(user: AuthUser | null): string {
  if (!user) return DEMO_ACTOR_LABEL;
  return `${user.fullName.trim()} (${formatRoleLabel(user.role)})`;
}

let customAdapter: AuthAdapter | null = null;
const postgresAdapter = new PostgresAuthAdapter();
const supabaseAdapter = new SupabaseAuthAdapter();

export function setAuthAdapter(adapter: AuthAdapter | null): void {
  customAdapter = adapter;
}

export function getAuthAdapter(): AuthAdapter {
  if (customAdapter) return customAdapter;
  if (isSupabaseAuthConfigured()) return supabaseAdapter;
  return postgresAdapter;
}
