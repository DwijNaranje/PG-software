import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, MapPin, Plus, RefreshCw, Pencil, X, CheckCircle2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Property = {
  id: string; name: string; address: string | null; city: string | null;
  state: string | null; pincode: string | null; status: "active" | "inactive";
  created_at: string;
};
type FormState = { name: string; address: string; city: string; state: string; pincode: string };
const blank: FormState = { name: "", address: "", city: "", state: "", pincode: "" };

export function PropertiesPage() {
  const { organizationId } = useAuth();
  const [rows, setRows] = useState<Property[]>([]);
  const [form, setForm] = useState<FormState>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !organizationId) { setLoading(false); return; }
    setLoading(true); setError("");
    const { data, error: queryError } = await supabase.from("properties")
      .select("id,name,address,city,state,pincode,status,created_at")
      .eq("organization_id", organizationId).order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    else setRows((data || []) as Property[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  function startEdit(item: Property) {
    setEditing(item.id); setForm({ name: item.name, address: item.address || "", city: item.city || "", state: item.state || "", pincode: item.pincode || "" });
    setShowForm(true); setError(""); setNotice("");
  }
  function closeForm() { setShowForm(false); setEditing(null); setForm(blank); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !organizationId) return;
    if (!form.name.trim()) { setError("Property name is required."); return; }
    setSaving(true); setError(""); setNotice("");
    const payload = { name: form.name.trim(), address: form.address.trim() || null, city: form.city.trim() || null, state: form.state.trim() || null, pincode: form.pincode.trim() || null };
    const result = editing
      ? await supabase.from("properties").update(payload).eq("id", editing).eq("organization_id", organizationId)
      : await supabase.from("properties").insert({ ...payload, organization_id: organizationId });
    if (result.error) setError(result.error.message);
    else { setNotice(editing ? "Property details updated." : "Property added successfully."); closeForm(); await load(); }
    setSaving(false);
  }

  async function toggleStatus(item: Property) {
    if (!supabase || !organizationId) return;
    const next = item.status === "active" ? "inactive" : "active";
    if (!window.confirm(next === "inactive" ? "Mark this property inactive? Existing resident and payment history will be retained." : "Reactivate this property?")) return;
    setError(""); setNotice("");
    const { error: updateError } = await supabase.from("properties").update({ status: next }).eq("id", item.id).eq("organization_id", organizationId);
    if (updateError) setError(updateError.message);
    else { setNotice(next === "inactive" ? "Property marked inactive." : "Property reactivated."); await load(); }
  }

  const activeCount = rows.filter((row) => row.status === "active").length;
  return <section className="module-page">
    <div className="page-heading">
      <div><div className="eyebrow">GOKUL PG / WORKSPACE</div><h1>Properties</h1><p>Manage the buildings and locations operated by Gokul PG.</p></div>
      <button className="primary-button" onClick={() => { closeForm(); setShowForm(true); setError(""); setNotice(""); }}><Plus size={16}/> Add property</button>
    </div>
    <div className="property-summary">
      <div className="property-summary-icon"><Building2 size={19}/></div>
      <div><strong>{rows.length} {rows.length === 1 ? "property" : "properties"}</strong><span>{activeCount} active · {rows.length - activeCount} inactive</span></div>
      <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    {error && <div className="module-alert" role="alert">{error}</div>}
    {notice && <div className="module-success" role="status"><CheckCircle2 size={15}/>{notice}</div>}
    {showForm && <form className="module-form-card" onSubmit={(e) => void submit(e)}>
      <div className="module-form-heading"><div><h2>{editing ? "Edit property" : "Add a property"}</h2><p>Enter the location details. You can add floors, rooms and beds next.</p></div><button type="button" className="icon-button" onClick={closeForm} aria-label="Close form"><X size={18}/></button></div>
      <div className="module-form-grid">
        <label>Property name *<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Gokul PG - Main Building"/></label>
        <label>Address<input maxLength={250} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street and building"/></label>
        <label>City<input maxLength={80} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City"/></label>
        <label>State<input maxLength={80} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State"/></label>
        <label>PIN code<input inputMode="numeric" maxLength={10} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/[^0-9-]/g, "") })} placeholder="PIN code"/></label>
      </div>
      <div className="module-form-actions"><button type="button" className="secondary-button" onClick={closeForm}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create property"}</button></div>
    </form>}
    {loading ? <div className="module-loading">Loading property records…</div> : rows.length === 0 ? <div className="module-empty"><div className="module-empty-icon"><Building2 size={25}/></div><h2>No properties added yet</h2><p>Add your first PG building or operating location. You can then configure floors, rooms and beds.</p><button className="primary-button" onClick={() => setShowForm(true)}><Plus size={15}/> Add first property</button></div> : <div className="property-list">
      {rows.map((item) => <article className="property-card" key={item.id}>
        <div className="property-card-icon"><Building2 size={20}/></div>
        <div className="property-card-main"><div className="property-card-title"><h2>{item.name}</h2><span className={item.status === "active" ? "property-status active" : "property-status"}>{item.status}</span></div>
          <p>{[item.address, item.city, item.state, item.pincode].filter(Boolean).join(", ") || "No address details added"}</p>
          <span className="property-card-meta"><MapPin size={12}/>{item.city || item.state || "Location not specified"}</span>
        </div>
        <div className="property-card-actions"><button className="secondary-button" onClick={() => startEdit(item)}><Pencil size={13}/> Edit</button><button className="secondary-button" onClick={() => void toggleStatus(item)}>{item.status === "active" ? "Deactivate" : "Reactivate"}</button></div>
      </article>)}
    </div>}
    <p className="module-footnote">Properties marked inactive are retained for historical records and are not deleted.</p>
  </section>;
}
