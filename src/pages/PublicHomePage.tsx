import { ArrowRight, Building2, KeyRound, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function PublicHomePage() {
  const { user, role, loading } = useAuth();
  const destination = user && role ? "/dashboard" : "/login";
  const actionLabel = user && role ? "Open dashboard" : "Staff login";

  return (
    <main className="public-home">
      <header className="public-home-nav">
        <Link to="/" className="public-home-brand"><span className="public-home-mark">I</span><span>INTRAHELP</span></Link>
        <Link to={destination} className="public-home-login"><KeyRound size={16} />{loading ? "Checking access…" : actionLabel}</Link>
      </header>
      <section className="public-home-hero">
        <div className="public-home-copy">
          <span className="public-home-eyebrow"><ShieldCheck size={15} /> PROPERTY MANAGEMENT, SIMPLIFIED</span>
          <h1>Run your PG operations from <span>one place.</span></h1>
          <p>Keep properties, rooms, residents and rent management organised with a secure workspace built for your team.</p>
          <div className="public-home-actions">
            <Link to={destination} className="public-home-primary">{loading ? "Please wait…" : actionLabel}<ArrowRight size={17} /></Link>
            <span>Secure access for Super Admin, Owners and Managers</span>
          </div>
        </div>
        <div className="public-home-visual" aria-hidden="true">
          <div className="home-visual-window">
            <div className="home-window-top"><span /><span /><span /><b>INTRAHELP · Workspace</b></div>
            <div className="home-window-body">
              <div className="home-window-sidebar"><i /><i /><i /><i /></div>
              <div className="home-window-content">
                <div className="home-window-title">Your property overview</div>
                <div className="home-window-cards"><i /><i /><i /></div>
                <div className="home-window-chart"><span /><span /><span /><span /><span /><span /><span /></div>
                <div className="home-window-row" /><div className="home-window-row short" />
              </div>
            </div>
          </div>
          <div className="home-float-card"><Building2 size={18} /><span><b>One secure workspace</b><small>For your whole team</small></span></div>
        </div>
      </section>
      <footer className="public-home-footer">© {new Date().getFullYear()} INTRAHELP <span>·</span> PROPERTY MANAGEMENT <span>·</span> Staff access only. Resident login is not available.</footer>
    </main>
  );
}
