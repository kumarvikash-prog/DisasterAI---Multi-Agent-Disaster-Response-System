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
import { useAuthContext } from "./AuthContext";
import { registerSchema, type RegisterFormValues } from "./schemas";
import styles from "./auth.module.css";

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
          <h1 className={styles.title}>Create your account</h1>
        <p className={styles.subtitle}>Report emergencies and track their status.</p>

        {isWaking && (
          <div className={styles.banner} data-variant="info">
            ⏳ Waking the server… this may take up to 60 seconds.
          </div>
        )}
        {cookiesBlocked && (
          <div className={styles.banner} data-variant="error">
            Your browser is blocking cookies. Auth requires cookies — please check your privacy
            settings.
          </div>
        )}
        {serverError && (
          <div className={styles.banner} data-variant="error">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className={styles.form}>
          <div className={styles.field}>
            <label htmlFor="register-name" className={styles.label}>
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              className={styles.input}
              data-invalid={!!errors.name}
              {...register("name")}
            />
            {errors.name && <p className={styles.fieldError}>{errors.name.message}</p>}
          </div>

          <div className={styles.field}>
            <label htmlFor="register-email" className={styles.label}>
              Email
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              className={styles.input}
              data-invalid={!!errors.email}
              {...register("email")}
            />
            {errors.email && <p className={styles.fieldError}>{errors.email.message}</p>}
          </div>

          <div className={styles.field}>
            <label htmlFor="register-password" className={styles.label}>
              Password
            </label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              className={styles.input}
              data-invalid={!!errors.password}
              {...register("password")}
            />
            {errors.password && <p className={styles.fieldError}>{errors.password.message}</p>}
            <p className={styles.hint}>At least 8 characters.</p>
          </div>

          <button
            id="register-submit"
            type="submit"
            className={styles.submitBtn}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className={styles.switchLink}>
          Already have an account?{" "}
          <Link to="/login" id="go-to-login">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  </div>
);
}
