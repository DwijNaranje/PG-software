import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";

export function RequireSuperAdmin() {
  const { user, role, loading, accessError, signOut } = useAuth();
  const navigate = useNavigate();
  if (loading) return <div className="auth-loading"><div className="auth-spinner" /><span>Verifying administrator access…</span></div>;
  if (!user) return <Navigate to="/admin" replace />;
  if (role !== "super_admin") return (
    <main className="access-denied"><div className="login-card">
      <div className="login-card-icon">!</div><span className="eyebrow">RESTRICTED AREA</span>
      <h2>Administrator access only</h2>
      <p className="login-intro">{accessError || "This account is not authorised to manage staff accounts."}</p>
      <button className="login-submit" onClick={async () => { await signOut(); navigate("/admin", { replace: true }); }}>Sign out</button>
    </div></main>
  );
  return <Outlet />;
}
