import type { AuthUser, UserRole } from "@/types/domain";
import {
  AuthError,
  type AuthAdapter,
  type AuthSessionResult,
  type SignInInput,
  type SignUpInput,
} from "./auth-adapter";

interface SupabaseUserPayload {
  id?: string;
  email?: string;
  user_metadata?: {
    full_name?: string;
    role?: string;
  };
}

interface SupabaseAuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: SupabaseUserPayload;
  error_description?: string;
  msg?: string;
  message?: string;
}

function getSupabaseAuthConfig(): { url: string; anonKey: string } | null {
  if (process.env.FORCE_LOCAL_AUTH === "true") return null;
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ""), anonKey };
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseAuthConfig() !== null;
}

function mapSupabaseUser(payload: SupabaseUserPayload | undefined): AuthUser {
  if (!payload?.id || !payload.email) {
    throw new AuthError("Data akun dari Supabase Auth tidak lengkap.", 502);
  }
  const rawRole = payload.user_metadata?.role;
  const role: UserRole =
    rawRole === "AKUNTAN_KJA" ? "AKUNTAN_KJA" : "PEMILIK_UMKM";
  const fullName =
    payload.user_metadata?.full_name?.trim() ||
    payload.email.split("@")[0] ||
    "Pengguna";
  return {
    id: payload.id,
    email: payload.email.toLowerCase(),
    fullName,
    role,
  };
}

function extractSupabaseError(data: SupabaseAuthResponse, fallback: string): string {
  return data.error_description || data.msg || data.message || fallback;
}

export class SupabaseAuthAdapter implements AuthAdapter {
  readonly provider = "SUPABASE" as const;

  private getConfig() {
    const config = getSupabaseAuthConfig();
    if (!config) {
      throw new AuthError("Konfigurasi Supabase Auth tidak tersedia.", 503);
    }
    return config;
  }

  async signUp(input: SignUpInput): Promise<AuthSessionResult> {
    const { url, anonKey } = this.getConfig();
    const res = await fetch(`${url}/auth/v1/signup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
      },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        data: {
          full_name: input.fullName.trim(),
          role: input.role,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as SupabaseAuthResponse;
    if (!res.ok) {
      const msg = extractSupabaseError(data, "Gagal mendaftarkan akun.");
      const status = res.status === 422 || /already/i.test(msg) ? 409 : 400;
      throw new AuthError(msg, status);
    }

    if (!data.access_token || !data.user) {
      throw new AuthError(
        "Akun dibuat. Silakan verifikasi email terlebih dahulu lalu masuk.",
        202,
      );
    }

    return {
      user: mapSupabaseUser(data.user),
      token: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: new Date(Date.now() + (data.expires_in ?? 60 * 60 * 24) * 1000),
    };
  }

  async signIn(input: SignInInput): Promise<AuthSessionResult> {
    const { url, anonKey } = this.getConfig();
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
      },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as SupabaseAuthResponse;
    if (!res.ok || !data.access_token || !data.user) {
      throw new AuthError(
        extractSupabaseError(data, "Email atau kata sandi tidak cocok."),
        401,
      );
    }

    return {
      user: mapSupabaseUser(data.user),
      token: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: new Date(Date.now() + (data.expires_in ?? 60 * 60 * 24) * 1000),
    };
  }

  async getUserByToken(token: string): Promise<AuthUser | null> {
    if (!token) return null;
    const { url, anonKey } = this.getConfig();
    try {
      const res = await fetch(`${url}/auth/v1/user`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as SupabaseUserPayload;
      return mapSupabaseUser(payload);
    } catch {
      return null;
    }
  }

  async signOut(token: string): Promise<void> {
    if (!token) return;
    const { url, anonKey } = this.getConfig();
    try {
      await fetch(`${url}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Best-effort remote logout; cookie is cleared unconditionally.
    }
  }
}
