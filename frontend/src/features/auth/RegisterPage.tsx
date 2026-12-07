import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";
import { DEMO_ENABLED } from "../../shared/config/features";
import { BrandMark } from "../../shared/components/BrandMark";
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
    <div
      className="min-h-dvh w-full flex flex-col justify-between bg-[#F6F8FC] text-[#0F1A33]"
      style={{ fontFamily: "var(--font-dai-sans)" }}
    >
      <header className="w-full max-w-5xl mx-auto px-6 py-5 flex items-center justify-between gap-4 flex-wrap">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-[#0F1A33] font-semibold text-base hover:text-[#2F49D1] transition-colors min-h-[44px]"
        >
          <BrandMark />
          <span>DisasterAI</span>
        </Link>
        <div className="flex items-center gap-4 text-sm">
          {DEMO_ENABLED && (
            <Link
              to="/demo/authority"
              className="text-[#46526B] hover:text-[#0F1A33] font-medium min-h-[44px] inline-flex items-center"
            >
              Authority demo
            </Link>
          )}
          <Link
            to="/"
            className="text-[#2F49D1] hover:text-[#1E2F8F] font-medium min-h-[44px] inline-flex items-center"
          >
            ← Back to overview
          </Link>
        </div>
      </header>

      <main className="w-full max-w-md mx-auto px-4 py-6 flex-1 flex flex-col justify-center">
        <div className="bg-white rounded-2xl border border-[#DCE2EE] p-6 sm:p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-[#0F1A33] tracking-tight m-0">
            Create your account
          </h1>
          <p className="text-sm text-[#46526B] mt-1 mb-6">
            Report emergencies and track their status.
          </p>

          {isWaking && (
            <div className="mb-4 p-3 rounded-xl bg-[#DDEFFA] border border-[#C5D8F6] text-[#0F1A33] text-xs font-medium flex items-center gap-2">
              <span aria-hidden="true">⏳</span>
              <span>Waking the server… this may take up to 60 seconds.</span>
            </div>
          )}

          {cookiesBlocked && (
            <div className="mb-4 p-3 rounded-xl bg-[#FDF3E1] border border-[#E8A33D] text-[#0F1A33] text-xs font-medium">
              Your browser is blocking cookies. Auth requires cookies — please check your privacy
              settings.
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-[#FEECEB] border border-[#B42318]/40 text-[#B42318] text-xs font-medium"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="register-name"
                className="block text-xs font-semibold text-[#33405C] uppercase tracking-wider mb-1.5"
              >
                Full name
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm bg-[#F6F8FC] focus:bg-white focus:outline-2 focus:outline-[#E8A33D] ${
                  errors.name ? "border-[#B42318]" : "border-[#C9D1E2]"
                }`}
                data-invalid={!!errors.name}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-[#B42318] font-medium mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-xs font-semibold text-[#33405C] uppercase tracking-wider mb-1.5"
              >
                Email
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm bg-[#F6F8FC] focus:bg-white focus:outline-2 focus:outline-[#E8A33D] ${
                  errors.email ? "border-[#B42318]" : "border-[#C9D1E2]"
                }`}
                data-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-[#B42318] font-medium mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-xs font-semibold text-[#33405C] uppercase tracking-wider mb-1.5"
              >
                Password
              </label>
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm bg-[#F6F8FC] focus:bg-white focus:outline-2 focus:outline-[#E8A33D] ${
                  errors.password ? "border-[#B42318]" : "border-[#C9D1E2]"
                }`}
                data-invalid={!!errors.password}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-[#B42318] font-medium mt-1">{errors.password.message}</p>
              )}
              <p className="text-xs text-[#4A5670] mt-1">At least 8 characters.</p>
            </div>

            <button
              id="register-submit"
              type="submit"
              className="w-full min-h-[48px] mt-2 py-3 px-4 rounded-xl font-semibold text-sm text-white bg-[#0F1A33] hover:bg-[#1E2F8F] disabled:opacity-50 disabled:pointer-events-none transition-colors flex items-center justify-center gap-2 cursor-pointer"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating account…" : "Create account"}
            </button>
          </form>

          <p className="text-center text-sm text-[#46526B] mt-6">
            Already have an account?{" "}
            <Link
              to="/login"
              id="go-to-login"
              className="font-semibold text-[#2F49D1] hover:text-[#1E2F8F] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>

      <footer className="text-center text-xs text-[#4A5670] px-4 py-5">
        This site is not an emergency service. In an emergency in India, call 112.
      </footer>
    </div>
  );
}
