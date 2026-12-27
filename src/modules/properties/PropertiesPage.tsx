import { useCallback, useEffect, useState } from "react";
import { Building2, CheckCircle2, RefreshCw } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Organization = {
  id: string;
  name: string;
};

export function PropertiesPage() {
  const { organizationId } = useAuth();
  const [propertyName, setPropertyName] = useState("Gokul PG");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !organizationId) {
      setPropertyName("Gokul PG");
      setError("Your account is not linked to the Gokul PG organization.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("organizations")
      .select("id,name")
      .eq("id", organizationId)
      .maybeSingle();

    if (queryError) {
      setError(queryError.message);
    } else if (data) {
      setPropertyName((data as Organization).name || "Gokul PG");
    } else {
      setError("The Gokul PG organization could not be found.");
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
          <p>Your active property.</p>
        </div>
        <button className="secondary-button" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && <div className="module-alert" role="alert">{error}</div>}

      <article className="property-card property-card-single">
        <div className="property-card-icon"><Building2 size={21} /></div>
        <div className="property-card-main">
          <div className="property-card-title">
            <h2>{loading ? "Loading property…" : propertyName}</h2>
          </div>
          <p>Gokul PG workspace</p>
        </div>
        <span className="property-status active"><CheckCircle2 size={11} /> Active</span>
      </article>
    </section>
  );
}
