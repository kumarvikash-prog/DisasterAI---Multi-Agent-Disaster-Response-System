/**
 * Citizen home page — placeholder for M1.1.
 * Shows the user's name and a logout button.
 * Report submission is added in M1.3.
 */

import { useNavigate } from "react-router-dom";
import { useAuthContext } from "../features/auth/AuthContext";
import styles from "./home.module.css";

export function CitizenHomePage() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>
          <img src="/favicon.png" alt="DisasterAI logo" style={{ width: 22, height: 22, objectFit: "contain" }} />
          <span>DisasterAI</span>
        </span>
        <div className={styles.headerRight}>
          <span className={styles.userName}>{user?.name}</span>
          <button id="citizen-logout" className={styles.logoutBtn} onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.hero}>
          <h1 className={styles.heroTitle}>Emergency Reporting</h1>
          <p className={styles.heroSub}>
            Report emergencies and track their response status in real time.
          </p>
          <div className={styles.comingSoon}>
            <span className={styles.badge}>Phase M1.3</span>
            <p>Incident reporting and status tracking coming soon.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
