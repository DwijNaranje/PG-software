import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, CheckCircle2, Edit3, RefreshCw, Save, X } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type PropertyProfile = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  status: "active" | "inactive" | "suspended";
};

type PropertyForm = {
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
};

const emptyForm: PropertyForm = {
  name: "", phone: "", email: "", address: "", city: "", state: "", pincode: ""
};

export function PropertiesPage() {
  const { organizationId, role, refreshOrganizationName } = useAuth();
  const isOwner = role === "owner";
  const [property, setProperty] = useState<PropertyProfile | null>(null);
  const [form, setForm] = useState<PropertyForm>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !organizationId) {
      setProperty(null);
      setError("Your account is not linked to an organization.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase.rpc("get_gokul_pg_property", {
      p_organization_id: organizationId
    });
    if (queryError) {
      setError(queryError.message);
      setProperty(null);
    } else {
      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        const profile = row as PropertyProfile;
        setProperty(profile);
        setForm({
          name: profile.name || "",
          phone: profile.phone || "",
          email: profile.email || "",
          address: profile.address || "",
          city: profile.city || "",
          state: profile.state || "",
          pincode: profile.pincode || ""
        });
      } else {
        setProperty(null);
        setError("The property profile could not be found.");
      }
    }
    setLoading(false);
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !organizationId) return;
    setSaving(true);
    setError("");
    setSuccess("");
    const { data, error: saveError } = await supabase.rpc("update_gokul_pg_property", {
      p_organization_id: organizationId,
      p_name: form.name.trim(),
      p_phone: form.phone.trim() || null,
      p_email: form.email.trim() || null,
      p_address: form.address.trim() || null,
      p_city: form.city.trim() || null,
      p_state: form.state.trim() || null,
      p_pincode: form.pincode.trim() || null,
      p_status: property?.status || "active"
    });
    if (saveError) {
      setError(saveError.message);
    } else {
      const updated = data as PropertyProfile;
      setProperty(updated);
      setEditing(false);
      await refreshOrganizationName();
      setSuccess("Property details updated. The new property name is now applied across the workspace.");
    }
    setSaving(false);
  };

  const changeStatus = async () => {
    if (!supabase || !organizationId || !property) return;
    const nextStatus = property.status === "active" ? "inactive" : "active";
    const confirmed = window.confirm(
      nextStatus === "inactive"
        ? "Deactivate this property? Staff access to operational records will be paused. Existing resident, rent and payment history will not be deleted. You can reactivate it later."
        : "Reactivate this property? Owner and Manager access to operational records will be restored."
    );
    if (!confirmed) return;
    setSaving(true);
    setError("");
    setSuccess("");
    const { data, error: statusError } = await supabase.rpc("update_gokul_pg_property", {
      p_organization_id: organizationId,
      p_name: form.name.trim() || property.name,
      p_phone: form.phone.trim() || null,
      p_email: form.email.trim() || null,
      p_address: form.address.trim() || null,
      p_city: form.city.trim() || null,
      p_state: form.state.trim() || null,
      p_pincode: form.pincode.trim() || null,
      p_status: nextStatus
    });
    if (statusError) {
      setError(statusError.message);
    } else {
      const updated = data as PropertyProfile;
      setProperty(updated);
      await refreshOrganizationName();
      setSuccess(nextStatus === "inactive" ? "The property has been deactivated." : "The property has been reactivated.");
    }
    setSaving(false);
  };

  const updateField = (key: keyof PropertyForm, value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  return (
    <section className="module-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{(property?.name || "PROPERTY").toUpperCase()} / WORKSPACE</div>
          <h1>Property</h1>
          <p>Manage the details used across your property workspace.</p>
        </div>
        <button className="secondary-button" onClick={() => void load()} disabled={loading || saving}>
          <RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && <div className="module-alert" role="alert">{error}</div>}
      {success && <div className="module-success" role="status">{success}</div>}

      {loading ? <div className="module-loading">Loading property…</div> : property ? (
        <>
          <button type="button" className="property-card property-card-single property-card-interactive"
            onClick={() => { if (isOwner) { setEditing(value => !value); setSuccess(""); } }}
            aria-label={isOwner ? "Open property details for editing" : "Property details"}>
            <div className="property-card-icon"><Building2 size={21} /></div>
            <div className="property-card-main">
              <div className="property-card-title"><h2>{property.name}</h2></div>
              <p>{[property.address, property.city, property.state, property.pincode].filter(Boolean).join(", ") || "Property address not added"}</p>
              <span className="property-card-meta">{property.phone || property.email || "Contact details not added"}</span>
            </div>
            <span className={"property-status " + (property.status === "active" ? "active" : "")}>
              <CheckCircle2 size={11} /> {property.status}
            </span>
            {isOwner && <span className="property-edit-hint"><Edit3 size={14} /> Edit</span>}
          </button>

          {editing && isOwner && (
            <form className="module-form-card property-edit-form" onSubmit={save}>
              <div className="module-form-heading">
                <div><h2>Edit property details</h2><p>These details are used across your workspace.</p></div>
                <button type="button" className="secondary-button" onClick={() => setEditing(false)}><X size={14} /> Close</button>
              </div>
              <div className="module-form-grid">
                <label>Property / PG name<input required maxLength={100} value={form.name} onChange={e => updateField("name",e.target.value)} /></label>
                <label>Contact phone<input type="tel" value={form.phone} onChange={e => updateField("phone",e.target.value)} /></label>
                <label>Contact email<input type="email" value={form.email} onChange={e => updateField("email",e.target.value)} /></label>
                <label>PIN code<input inputMode="numeric" maxLength={6} pattern="[0-9]{6}" value={form.pincode} onChange={e => updateField("pincode",e.target.value)} /></label>
                <label className="property-form-wide">Full address<input value={form.address} onChange={e => updateField("address",e.target.value)} /></label>
                <label>City<input value={form.city} onChange={e => updateField("city",e.target.value)} /></label>
                <label>State<input value={form.state} onChange={e => updateField("state",e.target.value)} /></label>
              </div>
              <div className="module-form-actions">
                <button type="button" className="secondary-button" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save property details"}</button>
              </div>
            </form>
          )}

          {isOwner && (
            <div className="property-management-actions">
              <div><strong>Property status</strong><span>{property.status === "active" ? "Your PG is active and staff can access operational modules." : "Your PG is deactivated. Operational access is paused until reactivated."}</span></div>
              <button type="button" className={property.status === "active" ? "danger-outline-button" : "primary-button"}
                onClick={() => void changeStatus()} disabled={saving}>
                {saving ? "Please wait…" : property.status === "active" ? "Deactivate property" : "Reactivate property"}
              </button>
            </div>
          )}
          {!isOwner && <p className="module-footnote">Only an Owner can edit property details or change its active status.</p>}
        </>
      ) : (
        <div className="module-empty"><div className="module-empty-icon"><Building2 size={25} /></div><h2>Property unavailable</h2><p>Ask the system administrator to check the property setup.</p></div>
      )}
    </section>
  );
}
