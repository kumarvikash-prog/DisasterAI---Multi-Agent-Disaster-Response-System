/**
 * Auth API functions — typed wrappers over the base apiClient.
 * All auth uses HttpOnly cookies; no tokens are handled by JS.
 */

import { apiClient } from "./client";

export interface UserResponse {
  id: string;
  name: string;
  email: string;
  role: "CITIZEN" | "AUTHORITY";
  created_at: string;
}

export interface AuthResponse {
  user: UserResponse;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export const authApi = {
  register: (payload: RegisterPayload) =>
    apiClient.post<AuthResponse>("/auth/register", payload),

  login: (payload: LoginPayload) =>
    apiClient.post<AuthResponse>("/auth/login", payload),

  refresh: () => apiClient.post<AuthResponse>("/auth/refresh"),

  logout: () => apiClient.post<void>("/auth/logout"),

  me: () => apiClient.get<UserResponse>("/auth/me"),
};
