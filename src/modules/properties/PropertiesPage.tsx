import { useCallback, useEffect, useState } from "react";
import { Building2, MapPin, RefreshCw, CheckCircle2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Property = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  status: "active" | "inactive";
};

export function PropertiesPage() {
  const { organizationId } = useAuth();
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !organizationId) {
      setProperty(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("properties")
      .select("id,name,address,city,state,pincode,status")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (queryError) {
      setError(queryError.message);
      setProperty(null);
    } else {
      setProperty(data as Property | null);
    }
    setLoading(false);
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="module-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">GOKUL PG / WORKSPACE</div>
          <h1>Property</h1>
          <p>Your organization operates from one active property.</p>
        </div>
        <button className="secondary-button" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className="property-summary">
        <div className="property-summary-icon"><Building2 size={19} /></div>
        <div>
          <strong>Gokul PG</strong>
          <span>Single organization · One active property</span>
        </div>
        <span className="property-status active"><CheckCircle2 size={11} /> Active</span>
      </div>

      {error && <div className="module-alert" role="alert">{error}</div>}

      {loading ? (
        <div className="module-loading">Loading Gokul PG property…</div>
      ) : property ? (
        <article className="property-card">
          <div className="property-card-icon"><Building2 size={20} /></div>
          <div className="property-card-main">
            <div className="property-card-title">
              <h2>{property.name}</h2>
              <span className="property-status active">Active</span>
            </div>
            <p>{[property.address, property.city, property.state, property.pincode].filter(Boolean).join(", ") || "Property address has not been added yet."}</p>
            <span className="property-card-meta">
              <MapPin size={12} /> {[property.city, property.state].filter(Boolean).join(", ") || "Location not specified"}
            </span>
          </div>
        </article>
      ) : (
        <div className="module-empty">
          <div className="module-empty-icon"><Building2 size={25} /></div>
          <h2>Gokul PG property is not configured</h2>
          <p>No active property record was found for this organization. Ask your system administrator to configure the single Gokul PG property in the database.</p>
        </div>
      )}
      <p className="module-footnote">Property creation, editing, deactivation and additional locations are disabled. Only the system administrator can maintain the single property record.</p>
    </section>
  );
}
