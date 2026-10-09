import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import illustrationImg from "../../assets/disasterai-login-illustration.png";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  ShieldPlusIcon,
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#FAF7F5] font-sans selection:bg-blue-600 selection:text-white">
      {/* Left Panel: Clean Image-Only Showcase */}
      <section className="w-full lg:w-[56%] xl:w-[58%] min-h-[320px] lg:min-h-screen flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-[#FAF7F5] border-b lg:border-b-0 lg:border-r border-[#EFE8E4] overflow-hidden">
        <div className="w-full max-w-4xl flex items-center justify-center">
          <img
            src={illustrationImg}
            alt="DisasterAI Emergency Response Operations Illustration"
            className="w-full h-auto max-h-[85vh] object-contain select-none"
          />
        </div>
      </section>

      {/* Right Panel: Login Form Card */}
      <section className="w-full lg:w-[44%] xl:w-[42%] flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-14 bg-[#F8FAFC] text-slate-900 min-h-screen">
        {/* Support Link */}
        <div className="flex items-center justify-end text-xs sm:text-sm text-slate-500 mb-6 lg:mb-0">
          <span>Need help?</span>
          <a
            href="mailto:support@disasterai.local"
            className="ml-1.5 font-semibold text-blue-600 hover:text-blue-700 transition-colors inline-flex items-center gap-1"
          >
            Contact support <ArrowRightIcon size={14} />
          </a>
        </div>

        {/* Elevated Form Card */}
        <div className="w-full max-w-md mx-auto my-auto bg-white rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-200/70 border border-slate-200/80">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/30">
              <ShieldPlusIcon size={20} />
            </div>
            <span className="font-bold text-lg tracking-tight text-slate-900">DisasterAI</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back
          </h1>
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

        {/* Footer Notice */}
        <div className="text-center text-[11px] sm:text-xs text-slate-400 mt-6 lg:mt-0">
          © 2026 DisasterAI. Emergency response coordination platform.
        </div>
      </section>
    </div>
  );
}
