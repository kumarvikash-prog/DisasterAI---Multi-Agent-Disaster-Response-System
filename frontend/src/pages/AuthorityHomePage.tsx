/**
 * Authority home page — placeholder for M1.1.
 * Shows the authority's name, role badge, and logout.
 * Incident list and dashboard are added in M1.5.
 */

import { useNavigate } from "react-router-dom";
import { useAuthContext } from "../features/auth/AuthContext";
import styles from "./home.module.css";

export function AuthorityHomePage() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>🚨 DisasterAI</span>
        <div className={styles.headerRight}>
          <span className={styles.roleBadge}>AUTHORITY</span>
          <span className={styles.userName}>{user?.name}</span>
          <button id="authority-logout" className={styles.logoutBtn} onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.hero}>
          <h1 className={styles.heroTitle}>Authority Dashboard</h1>
          <p className={styles.heroSub}>
            Review AI-triaged incidents, approve dispatch plans, and manage resources.
          </p>
          <div className={styles.comingSoon}>
            <span className={styles.badge}>Phase M1.2 – M1.5</span>
            <p>Resources, hospitals, incidents, and dispatch coming soon.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
