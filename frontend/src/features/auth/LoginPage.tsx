/**
 * Login page — email + password form with:
 * - React Hook Form + Zod validation
 * - Auth cookie set server-side on success (cookie is HttpOnly, invisible to JS)
 * - Redirect to saved return path or role-based home after login
 * - "Waking server…" banner if backend takes > 5 s
 * - "Cookies blocked" message if /me fails after successful login
 */

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";
import { useAuthContext } from "./AuthContext";
import { loginSchema, type LoginFormValues } from "./schemas";
import styles from "./auth.module.css";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { revalidate, user, status } = useAuthContext();
  const [serverError, setServerError] = useState<string | null>(null);
  const [cookiesBlocked, setCookiesBlocked] = useState(false);
  const [isWaking, setIsWaking] = useState(false);
  const wakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  /* Redirect if already logged in */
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

    /* Show "Waking server…" if the request takes more than 5 seconds */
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

    /* Verify cookies were accepted by the browser */
    await revalidate();
    if (status !== "authenticated") {
      setCookiesBlocked(true);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.heroSection}>
          <img
            src="/favicon.png"
            alt="DisasterAI Emergency Response System"
            className={styles.heroEmblem}
          />
        </div>

        <div className={styles.card}>
          <div className={styles.logo}>
            <img src="/favicon.png" alt="DisasterAI logo" className={styles.logoImg} />
          </div>
          <h1 className={styles.title}>Sign in to DisasterAI</h1>

          {isWaking && (
            <div className={styles.banner} data-variant="info">
              ⏳ Waking the server… this may take up to 60 seconds.
            </div>
          )}
          {cookiesBlocked && (
            <div className={styles.banner} data-variant="error">
              Your browser is blocking cookies for this site. Auth requires cookies — please check
              your privacy settings.
            </div>
          )}
          {serverError && (
            <div className={styles.banner} data-variant="error">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className={styles.form}>
            <div className={styles.field}>
              <label htmlFor="login-email" className={styles.label}>
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className={styles.input}
                data-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email && <p className={styles.fieldError}>{errors.email.message}</p>}
            </div>

            <div className={styles.field}>
              <label htmlFor="login-password" className={styles.label}>
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                className={styles.input}
                data-invalid={!!errors.password}
                {...register("password")}
              />
              {errors.password && <p className={styles.fieldError}>{errors.password.message}</p>}
            </div>

            <button
              id="login-submit"
              type="submit"
              className={styles.submitBtn}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className={styles.switchLink}>
            Don&apos;t have an account?{" "}
            <Link to="/register" id="go-to-register">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
