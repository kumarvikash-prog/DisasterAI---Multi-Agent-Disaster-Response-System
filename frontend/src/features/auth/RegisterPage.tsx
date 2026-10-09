/**
 * Register page — name + email + password form.
 * Role cannot be supplied (backend rejects extra fields).
 * All new accounts are CITIZEN.
 */

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";
import { ShieldPlusIcon } from "../../shared/components/icons";
import { useAuthContext } from "./AuthContext";
import { registerSchema, type RegisterFormValues } from "./schemas";

export function RegisterPage() {
  const navigate = useNavigate();
  const { revalidate, user, status } = useAuthContext();
  const [serverError, setServerError] = useState<string | null>(null);
  const [cookiesBlocked, setCookiesBlocked] = useState(false);
  const [isWaking, setIsWaking] = useState(false);
  const wakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  useEffect(() => {
    if (status === "authenticated" && user) {
      navigate(user.role === "AUTHORITY" ? "/authority" : "/citizen", { replace: true });
    }
  }, [status, user, navigate]);

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    setCookiesBlocked(false);

    wakeTimer.current = setTimeout(() => setIsWaking(true), 5000);
    try {
      await authApi.register({
        name: values.name,
        email: values.email,
        password: values.password,
      });
    } catch (err) {
      setIsWaking(false);
      if (wakeTimer.current) clearTimeout(wakeTimer.current);
      if (err instanceof ApiRequestError) {
        if (err.status === 409) {
          setServerError("An account with this email already exists. Try logging in.");
        } else if (err.status === 429) {
          const ra = (err.error.details?.retry_after_seconds as number) ?? 60;
          setServerError(`Too many attempts. Wait ${ra}s before trying again.`);
        } else {
          setServerError("Registration failed. Please try again.");
        }
      } else {
        setServerError("Unable to connect. Check your internet connection.");
      }
      return;
    }
    if (wakeTimer.current) clearTimeout(wakeTimer.current);
    setIsWaking(false);

    await revalidate();
    if (status !== "authenticated") {
      setCookiesBlocked(true);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF7F5] p-4 sm:p-6 lg:p-8 font-sans selection:bg-blue-600 selection:text-white">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-[#DFE6EF] p-6 sm:p-8">
        {/* Brand Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25">
            <ShieldPlusIcon size={22} />
          </div>
          <div>
            <span className="font-extrabold text-lg tracking-tight text-[#172B45] block">
              DisasterAI
            </span>
            <span className="text-xs text-slate-500 font-medium tracking-wide block">
              Autonomous Emergency Response Platform
            </span>
          </div>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#172B45] tracking-tight">Create your account</h1>
          <p className="text-sm text-slate-500 mt-1">Report emergencies and track their status.</p>
        </div>

        {/* Server waking notice */}
        {isWaking && (
          <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium flex items-center gap-2">
            <span>⏳ Waking the server… this may take up to 60 seconds.</span>
          </div>
        )}

        {/* Cookie warning banner */}
        {cookiesBlocked && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
            Your browser is blocking cookies. Auth requires cookies — please check your privacy settings.
          </div>
        )}

        {/* Server error banner */}
        {serverError && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div>
            <label htmlFor="register-name" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-slate-50/50 focus:outline-none focus:ring-2 transition-all ${
                errors.name
                  ? "border-red-400 focus:ring-red-400/30"
                  : "border-[#DFE6EF] focus:ring-blue-600/30 focus:border-blue-600"
              }`}
              data-invalid={!!errors.name}
              {...register("name")}
            />
            {errors.name && <p className="text-xs text-red-600 font-medium mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="register-email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-slate-50/50 focus:outline-none focus:ring-2 transition-all ${
                errors.email
                  ? "border-red-400 focus:ring-red-400/30"
                  : "border-[#DFE6EF] focus:ring-blue-600/30 focus:border-blue-600"
              }`}
              data-invalid={!!errors.email}
              {...register("email")}
            />
            {errors.email && <p className="text-xs text-red-600 font-medium mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="register-password" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-slate-50/50 focus:outline-none focus:ring-2 transition-all ${
                errors.password
                  ? "border-red-400 focus:ring-red-400/30"
                  : "border-[#DFE6EF] focus:ring-blue-600/30 focus:border-blue-600"
              }`}
              data-invalid={!!errors.password}
              {...register("password")}
            />
            {errors.password && <p className="text-xs text-red-600 font-medium mt-1">{errors.password.message}</p>}
            <p className="text-xs text-slate-400 mt-1">At least 8 characters.</p>
          </div>

          <button
            id="register-submit"
            type="submit"
            className="w-full mt-2 py-3 px-4 rounded-xl font-semibold text-sm text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:pointer-events-none transition-all flex items-center justify-center gap-2"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account?{" "}
          <Link to="/login" id="go-to-login" className="font-semibold text-blue-600 hover:text-blue-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
