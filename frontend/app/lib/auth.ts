export type AuthUser = {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  role: "SUPER_ADMIN" | "ADMIN" | "MANAGER" | "CHATTEUR" | "VIRTUAL_ASSISTANT";
  forcePasswordChange: boolean;
};

export type AccountRole = AuthUser["role"];

export type ManagedUser = {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  role: AccountRole;
  isActive: boolean;
  forcePasswordChange: boolean;
  createdAt: string;
};

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : body?.message;
    throw new Error(message || "Une erreur est survenue. Réessaie.");
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function signIn(username: string, password: string) {
  const result = await request<{ user: AuthUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  return result.user;
}

export async function getCurrentUser() {
  try {
    return await request<AuthUser>("/auth/me");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("Unauthorized")) {
      throw error;
    }
  }

  try {
    await request<void>("/auth/refresh", { method: "POST" });
    return await request<AuthUser>("/auth/me");
  } catch {
    return null;
  }
}

export async function signOut() {
  await request<{ success: boolean }>("/auth/logout", { method: "POST" });
}

export function getUsers() {
  return request<ManagedUser[]>("/users?page=1&limit=100");
}

export function createUser(input: {
  username: string;
  email?: string;
  name?: string;
  password: string;
  role: Exclude<AccountRole, "SUPER_ADMIN">;
}) {
  return request<ManagedUser>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateUser(
  id: string,
  input: Partial<Pick<ManagedUser, "username" | "email" | "name" | "role">>,
) {
  return request<ManagedUser>(`/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateUserStatus(id: string, isActive: boolean) {
  return request<ManagedUser>(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function resetUserPassword(id: string) {
  return request<{ temporaryPassword: string; expiresAt: string }>(
    `/users/${id}/reset-password`,
    { method: "POST" },
  );
}
