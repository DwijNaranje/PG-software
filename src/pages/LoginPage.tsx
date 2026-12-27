import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";

const ADMIN_LOGIN_PATH = "/admin";

export function LoginPage({ adminOnly = false }: { adminOnly?: boolean }) {
  const { user, role, loading: authLoading, accessError } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!authLoading && user && role) {
    if (adminOnly && role !== "super_admin") return <Navigate to="/login" replace />;
    if (!adminOnly && role === "super_admin") return <Navigate to="/admin/console" replace />;
    if (!adminOnly && role === "super_admin") return <Navigate to={ADMIN_LOGIN_PATH} replace />;
    return <Navigate to={role === "super_admin" ? "/admin/console" : (location.state as { from?: string } | null)?.from || "/dashboard"} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supabase || !isSupabaseConfigured) {
      setError("Supabase is not configured. Please add the project URL and publishable key.");
      return;
    }
    setSubmitting(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError(signInError.message === "Invalid login credentials" ? "Incorrect email or password." : signInError.message);
    setSubmitting(false);
  }

  return (
    <main className="login-page">
      <section className="login-visual">
        <div className="login-visual-content">
          <Link to="/" className="login-brand"><span className="login-brand-mark">I</span><span>INTRAHELP</span></Link>
          <div className="login-message">
            <span className="login-kicker">{adminOnly ? "RESTRICTED PLATFORM ACCESS" : "PROPERTY MANAGEMENT PLATFORM"}</span>
            <h1>{adminOnly ? "Platform administration, securely." : "One place to manage every part of your PG."}</h1>
            <p>Secure access for property owners and operations managers.</p>
          </div>
          <div className="login-visual-footer"><ShieldCheck size={16} /> Secure staff access · Powered by Supabase</div>
        </div>
        <div className="login-orb login-orb-one" /><div className="login-orb login-orb-two" />
      </section>
      <section className="login-panel-wrap">
        <div className="login-card">
          <div className="login-card-icon"><KeyRound size={21} /></div>
          <span className="eyebrow">{adminOnly ? "SUPER ADMINISTRATOR" : "WELCOME BACK"}</span>
          <h2>{adminOnly ? "Platform administrator sign in" : "Sign in to your account"}</h2>
          <p className="login-intro">{adminOnly ? "This restricted sign-in is for the designated platform administrator only." : "Use the account credentials created for you by your administrator."}</p>
          {!isSupabaseConfigured && <div className="login-alert">Supabase is not configured. Add the required environment variables before signing in.</div>}
          {accessError && user && <div className="login-alert">{accessError}</div>}
          {error && <div className="login-alert" role="alert">{error}</div>}
          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} required />
            <div className="login-password-label"><label htmlFor="login-password">Password</label></div>
            <div className="password-field">
              <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} required />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
            <button className="login-submit" type="submit" disabled={submitting || !isSupabaseConfigured}>{submitting ? "Signing in…" : "Sign in securely"}</button>
          </form>
          <div className="login-footnote"><ShieldCheck size={14} /> {adminOnly ? "Access is checked against the platform administrator registry." : "Access is limited to authorised Owner and Manager accounts."}</div>
          <Link to="/" className="login-home-link">← Back to home</Link>
        </div>
        <div className="login-copyright">© {new Date().getFullYear()} INTRAHELP. All rights reserved.</div>
      </section>
    </main>
  );
}
