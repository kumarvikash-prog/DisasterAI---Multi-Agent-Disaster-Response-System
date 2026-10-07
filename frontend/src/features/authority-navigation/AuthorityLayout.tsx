import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuthContext } from "../auth/AuthContext";
import styles from "./authority-layout.module.css";

export function AuthorityLayout() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <NavLink to="/authority" className={styles.brand}>
            <img src="/favicon.png" alt="DisasterAI logo" style={{ width: 22, height: 22, objectFit: "contain" }} />
            <span>DisasterAI</span>
          </NavLink>

          <nav className={styles.nav} aria-label="Authority navigation">
            <NavLink
              to="/authority"
              end
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`
              }
              id="nav-incidents"
            >
              📋 Incidents
            </NavLink>

            <NavLink
              to="/authority/resources"
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`
              }
              id="nav-resources"
            >
              🚒 Resources
            </NavLink>

            <NavLink
              to="/authority/hospitals"
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`
              }
              id="nav-hospitals"
            >
              🏥 Hospitals
            </NavLink>
          </nav>
        </div>

        <div className={styles.headerRight}>
          <span className={styles.roleBadge}>AUTHORITY</span>
          <span className={styles.userName}>{user?.name}</span>
          <button
            id="authority-logout"
            type="button"
            className={styles.logoutBtn}
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
