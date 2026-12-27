import { ArrowUpRight, Construction } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  const { organizationName } = useAuth();
  const propertyName = organizationName?.trim() || "Your property";
  return (
    <section className="module-page">
      <div className="page-heading">
        <div><div className="eyebrow">{propertyName.toUpperCase()} / WORKSPACE</div><h1>{title}</h1><p>{description}</p></div>
      </div>
      <div className="coming-card">
        <div className="coming-icon"><Construction size={24} /></div>
        <span className="status-chip status-planned">Foundation in progress</span>
        <h2>{title} module</h2>
        <p>This module is part of the approved {propertyName} roadmap. Secure database workflows are being added in stages.</p>
        <div className="coming-foot">No sample resident or financial data is displayed here.<ArrowUpRight size={16} /></div>
      </div>
    </section>
  );
}
