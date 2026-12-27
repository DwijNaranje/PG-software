import { Navigate, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";

export function RequireAuth() {
  const { user, role, loading, accessError, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return <div className="auth-loading"><div className="auth-spinner" /><span>Verifying secure access…</span></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!role) return (
    <main className="access-denied">
      <div className="login-card">
        <div className="login-card-icon">!</div>
        <span className="eyebrow">ACCOUNT ACCESS</span>
        <h2>Access not configured</h2>
        <p className="login-intro">{accessError || "Your account does not have an active staff role."}</p>
        <button className="login-submit" onClick={async () => { await signOut(); navigate("/login", { replace: true }); }}>Sign out and return to login</button>
      </div>
    </main>
  );
  if (role === "super_admin") return <Navigate to="/admin/console" replace />;
  return <Outlet />;
}
