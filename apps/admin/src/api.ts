import type { Grant, MeResponse, PublicUser } from "@istakip/shared";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Beklenmeyen hata.");
  return data as T;
}

export type { Grant, MeResponse, PublicUser };

export interface Invitation {
  id: string; email: string; fullName: string; roleKey: string; roleName: string;
  departmentId: string | null; status: "pending" | "accepted" | "revoked" | "expired"; expiresAt: string; createdAt: string;
}
export interface Department { id: string; name: string }
export interface Role { key: string; name: string; rank: number; description: string; isSystem: boolean; grants?: Grant[] }

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" }) : "—";
