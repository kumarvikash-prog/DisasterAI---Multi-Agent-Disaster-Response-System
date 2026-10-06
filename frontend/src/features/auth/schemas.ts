/**
 * Zod schemas for auth form validation.
 * Mirror the backend's RegisterRequest and LoginRequest constraints.
 */

import { z } from "zod";

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

export const registerSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required")
    .max(100, "Name must be 100 characters or fewer")
    .refine((v) => v.trim().length > 0, "Name must not be blank"),
  email: z.string().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .refine(
      (v) => byteLength(v) <= 72,
      "Password must not exceed 72 bytes (use fewer emoji or shorter text)",
    ),
});

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type RegisterFormValues = z.infer<typeof registerSchema>;
export type LoginFormValues = z.infer<typeof loginSchema>;
