import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";
import {
  ArrowRightIcon,
  ClockIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
  ShieldPlusIcon,
  UsersIcon,
  ZapIcon,
} from "../../shared/components/icons";
import { useAuthContext } from "./AuthContext";
import { loginSchema, type LoginFormValues } from "./schemas";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { revalidate, user, status } = useAuthContext();
  const [serverError, setServerError] = useState<string | null>(null);
  const [cookiesBlocked, setCookiesBlocked] = useState(false);
  const [isWaking, setIsWaking] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const wakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (status === "authenticated" && user) {
      const searchRedirect = new URLSearchParams(location.search).get("redirect");
      const target =
        (location.state as { from?: string } | null)?.from ??
        searchRedirect ??
        (user.role === "AUTHORITY" ? "/authority" : "/citizen");
      navigate(target, { replace: true });
    }
  }, [status, user, navigate, location.state, location.search]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setCookiesBlocked(false);

    wakeTimer.current = setTimeout(() => setIsWaking(true), 5000);
    try {
      await authApi.login({ email: values.email, password: values.password });
    } catch (err) {
      setIsWaking(false);
      if (wakeTimer.current) clearTimeout(wakeTimer.current);
      if (err instanceof ApiRequestError) {
        if (err.status === 429) {
          const ra = (err.error.details?.retry_after_seconds as number) ?? 60;
          setServerError(`Too many attempts. Wait ${ra}s before trying again.`);
        } else {
          setServerError("Invalid email or password.");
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#080E1A] text-slate-100 font-sans selection:bg-blue-600 selection:text-white">
      {/* Left Column: Hero & Branding Showcase */}
      <section className="relative w-full lg:w-[54%] xl:w-[56%] flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 overflow-hidden bg-gradient-to-br from-[#0B1528] via-[#091120] to-[#050B14]">
        {/* Ambient lighting glows */}
        <div
          aria-hidden="true"
          className="absolute -top-32 -left-32 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute top-1/2 -right-24 w-80 h-80 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none"
        />

        {/* Top brand header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/30 ring-1 ring-white/20">
            <ShieldPlusIcon size={24} />
          </div>
          <div>
            <span className="font-extrabold text-xl sm:text-2xl tracking-tight text-white block">
              DisasterAI
            </span>
            <span className="text-xs text-slate-400 font-medium tracking-wide block">
              Smarter response. Safer communities.
            </span>
          </div>
        </div>

        {/* Center content */}
        <div className="relative z-10 my-8 sm:my-10 max-w-xl">
          {/* Prominent logo badge */}
          <div className="inline-flex items-center gap-3 p-2 pr-4 mb-6 rounded-2xl bg-white/[0.07] backdrop-blur-md border border-white/15 shadow-xl ring-1 ring-white/10">
            <img
              src="/logo.png"
              alt="DisasterAI Emblem"
              className="w-12 h-12 object-contain drop-shadow-md rounded-xl"
            />
            <div className="text-left">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400 block">
                Next-Gen Coordination
              </span>
              <span className="text-xs font-medium text-slate-200 block">
                Unified emergency response network
              </span>
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl xl:text-5xl font-black text-white tracking-tight leading-[1.15]">
            From reports to{" "}
            <span className="bg-gradient-to-r from-blue-400 via-sky-300 to-teal-300 bg-clip-text text-transparent">
              real help.
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed font-normal">
            DisasterAI connects citizens, response authorities, and critical resources through
            AI-powered incident analysis and coordinated action.
          </p>

          {/* 4 Feature highlight cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-8">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 backdrop-blur-sm transition-colors">
              <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-400/30 shrink-0">
                <FileTextIcon size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-white">Quick Reporting</h2>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug mt-0.5">
                  Report emergencies with text, photo or location
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 backdrop-blur-sm transition-colors">
              <div className="p-2 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-400/30 shrink-0">
                <ZapIcon size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-white">AI-Powered Analysis</h2>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug mt-0.5">
                  Identify hazards, assess severity and suggest resources
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 backdrop-blur-sm transition-colors">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-400/30 shrink-0">
                <UsersIcon size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-white">Coordinated Response</h2>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug mt-0.5">
                  Enable authorities to dispatch the right resources
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 backdrop-blur-sm transition-colors">
              <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-400/30 shrink-0">
                <ShieldPlusIcon size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-white">Safer Communities</h2>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug mt-0.5">
                  Faster response. Better outcomes. Lives saved.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom proof metrics bar */}
        <div className="relative z-10 pt-4">
          <div className="grid grid-cols-3 gap-2 sm:gap-4 p-4 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 shrink-0">
                <UsersIcon size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white truncate">1,200+</div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">People helped</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
                <ShieldCheckIcon size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white truncate">98%</div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                  Coordination
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                <ClockIcon size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white truncate">Faster</div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                  Decisions
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Clean, Modern Login Form Card */}
      <section className="w-full lg:w-[46%] xl:w-[44%] flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 bg-[#F8FAFC] text-slate-900">
        {/* Support link in header */}
        <div className="flex items-center justify-end text-xs sm:text-sm text-slate-500 mb-6 lg:mb-0">
          <span>Need help?</span>
          <a
            href="mailto:support@disasterai.local"
            className="ml-1.5 font-semibold text-blue-600 hover:text-blue-700 transition-colors inline-flex items-center gap-1"
          >
            Contact support <ArrowRightIcon size={14} />
          </a>
        </div>

        {/* Centered elevated form card */}
        <div className="w-full max-w-md mx-auto my-auto bg-white rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-200/70 border border-slate-200/80">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/30">
              <ShieldPlusIcon size={20} />
            </div>
            <span className="font-bold text-lg tracking-tight text-slate-900">DisasterAI</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-6">
            Sign in to continue to DisasterAI
          </p>

          {/* Feedback & Alert Banners */}
          {isWaking && (
            <div className="mb-5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs sm:text-sm flex items-center gap-2">
              <span className="animate-pulse">⏳</span>
              <span>Waking the server… this may take up to 60 seconds.</span>
            </div>
          )}

          {cookiesBlocked && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm">
              Your browser is blocking cookies for this site. Auth requires cookies — please check
              your privacy settings.
            </div>
          )}

          {serverError && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {/* Email Address */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Email address
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                  <MailIcon size={18} />
                </div>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={`w-full pl-10 pr-4 py-2.5 bg-slate-50 hover:bg-slate-50/80 focus:bg-white text-slate-900 placeholder:text-slate-400 text-sm rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                    errors.email ? "border-red-400 focus:ring-red-500" : "border-slate-300"
                  }`}
                  data-invalid={!!errors.email}
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-red-600 font-medium mt-1">{errors.email.message}</p>
              )}
            </div>

            {/* Password with Eye Toggle */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Password
                </label>
                <span
                  title="Contact your administrator to reset credentials"
                  className="text-xs text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                >
                  Forgot password?
                </span>
              </div>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                  <LockIcon size={18} />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className={`w-full pl-10 pr-11 py-2.5 bg-slate-50 hover:bg-slate-50/80 focus:bg-white text-slate-900 placeholder:text-slate-400 text-sm rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                    errors.password ? "border-red-400 focus:ring-red-500" : "border-slate-300"
                  }`}
                  data-invalid={!!errors.password}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 p-1 text-slate-400 hover:text-slate-600 transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-red-600 font-medium mt-1">{errors.password.message}</p>
              )}
            </div>

            {/* Submit Button */}
            <button
              id="login-submit"
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm sm:text-base rounded-xl shadow-md shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
            >
              {isSubmitting ? (
                <span>Signing in…</span>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRightIcon size={18} />
                </>
              )}
            </button>
          </form>

          {/* Switch to Register */}
          <p className="mt-6 text-center text-xs sm:text-sm text-slate-500">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              id="go-to-register"
              className="font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-colors ml-1"
            >
              Create account →
            </Link>
          </p>
        </div>

        {/* Bottom copyright / security notice */}
        <div className="text-center text-[11px] sm:text-xs text-slate-400 mt-6 lg:mt-0">
          © 2026 DisasterAI. Emergency response coordination platform.
        </div>
      </section>
    </div>
  );
}
