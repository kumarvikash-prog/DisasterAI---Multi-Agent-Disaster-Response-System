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
} from "../../shared/components/icons";
import { DEMO_ENABLED } from "../../shared/config/features";
import { BrandMark } from "../../shared/components/BrandMark";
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
          <div className="rounded-xl bg-[#F6F8FC] border border-[#E6EAF3] px-4 py-3 mb-6 flex items-center justify-center">
            <img
              src={illustrationImg}
              alt="DisasterAI Emergency Response Operations Illustration"
              className="w-full max-h-36 object-contain select-none"
            />
          </div>

          <h1 className="text-2xl font-semibold text-[#0F1A33] tracking-tight m-0">
            Welcome back
          </h1>
          <p className="text-sm text-[#46526B] mt-1 mb-6">
            Sign in to continue to DisasterAI
          </p>

          {isWaking && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#DDEFFA] border border-[#C5D8F6] text-[#0F1A33] text-xs sm:text-sm flex items-center gap-2">
              <span aria-hidden="true">⏳</span>
              <span>Waking the server… this may take up to 60 seconds.</span>
            </div>
          )}

          {cookiesBlocked && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#FDF3E1] border border-[#E8A33D] text-[#0F1A33] text-xs sm:text-sm">
              Your browser is blocking cookies for this site. Auth requires cookies — please check
              your privacy settings.
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-[#FEECEB] border border-[#B42318]/40 text-[#B42318] text-xs sm:text-sm font-medium"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#33405C] mb-1.5"
              >
                Email address
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-[#4A5670] pointer-events-none">
                  <MailIcon size={18} />
                </div>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={`w-full pl-10 pr-4 py-2.5 bg-[#F6F8FC] focus:bg-white text-[#0F1A33] placeholder:text-[#4A5670] text-sm rounded-xl border transition-colors focus:outline-2 focus:outline-[#E8A33D] ${
                    errors.email ? "border-[#B42318]" : "border-[#C9D1E2]"
                  }`}
                  data-invalid={!!errors.email}
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-[#B42318] font-medium mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#33405C]"
                >
                  Password
                </label>
                <span
                  title="Contact your administrator to reset credentials"
                  className="text-xs text-[#2F49D1] font-medium"
                >
                  Forgot password?
                </span>
              </div>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-[#4A5670] pointer-events-none">
                  <LockIcon size={18} />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className={`w-full pl-10 pr-11 py-2.5 bg-[#F6F8FC] focus:bg-white text-[#0F1A33] placeholder:text-[#4A5670] text-sm rounded-xl border transition-colors focus:outline-2 focus:outline-[#E8A33D] ${
                    errors.password ? "border-[#B42318]" : "border-[#C9D1E2]"
                  }`}
                  data-invalid={!!errors.password}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 p-1.5 text-[#4A5670] hover:text-[#0F1A33] transition-colors rounded-md"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-[#B42318] font-medium mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              id="login-submit"
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] mt-2 py-3 px-4 bg-[#0F1A33] hover:bg-[#1E2F8F] disabled:opacity-60 text-white font-semibold text-sm sm:text-base rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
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

          <p className="mt-6 text-center text-sm text-[#46526B]">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              id="go-to-register"
              className="font-semibold text-[#2F49D1] hover:text-[#1E2F8F] hover:underline ml-1"
            >
              Create account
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
