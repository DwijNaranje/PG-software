import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Search, UserPlus, RefreshCw, Users, X, Save, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Resident = { id:string; full_name:string; phone:string; whatsapp_number:string|null; email:string|null; emergency_contact_phone?:string|null; govt_id_type?:string|null; govt_id_number?:string|null; govt_id_photo_path?:string|null; joining_date:string; status:"active"|"notice_period"|"checked_out"|"archived" };
type Allocation = { id:string; resident_id:string; bed_id:string; room_id:string; start_date:string; monthly_rent:number; security_deposit_amount:number; status:string };
type BedOption = { id:string; bed_number:string; room_id:string; room_number:string; floor_name:string; default_monthly_rent:number; default_deposit:number; operational_status:string; room_status:string };

export function ResidentsPage() {
  const { organizationId, organizationName, role } = useAuth();
  const propertyName = organizationName?.trim() || "Your property";
  const canManage = role === "owner" || role === "manager";
  const [propertyId,setPropertyId]=useState("");
  const [residents,setResidents]=useState<Resident[]>([]);
  const [allocations,setAllocations]=useState<Allocation[]>([]);
  const [beds,setBeds]=useState<BedOption[]>([]);
  const [bedLabels,setBedLabels]=useState<Map<string,{room_number:string;bed_number:string}>>(new Map());
  const [inventoryInfo,setInventoryInfo]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [search,setSearch]=useState("");
  const [showForm,setShowForm]=useState(false);
  const [editingResident,setEditingResident]=useState<Resident|null>(null);
  const [editForm,setEditForm]=useState({full_name:"",phone:"",whatsapp_number:"",email:"",emergency_contact_phone:"",govt_id_type:"",govt_id_number:"",joining_date:""});
  const [form,setForm]=useState({full_name:"",phone:"",whatsapp_number:"",email:"",emergency_contact_phone:"",govt_id_type:"",govt_id_number:"",joining_date:new Date().toISOString().slice(0,10),bed_id:"",monthly_rent:"",security_deposit:"",billing_day:"5"});
  const [govtIdPhoto,setGovtIdPhoto]=useState<File|null>(null);

  const load=useCallback(async()=>{
    if(!supabase||!organizationId){setError("Your account is not linked to the property.");setLoading(false);return;}
    setLoading(true);setError("");
    const property=await supabase.from("properties").select("id").eq("organization_id",organizationId).eq("status","active").limit(1).maybeSingle();
    if(property.error||!property.data){setError(property.error?.message||"No active property is configured.");setLoading(false);return;}
    const pid=property.data.id as string;setPropertyId(pid);
    const [r,a,b,roomResult,floorResult]=await Promise.all([
      supabase.from("residents").select("id,full_name,phone,whatsapp_number,email,emergency_contact_phone,govt_id_type,govt_id_number,govt_id_photo_path,joining_date,status").eq("organization_id",organizationId).eq("property_id",pid).order("created_at",{ascending:false}),
      supabase.from("resident_allocations").select("id,resident_id,bed_id,room_id,start_date,monthly_rent,security_deposit_amount,status").eq("organization_id",organizationId).eq("property_id",pid),
      // Use the same tenant/property scope as Rooms & Beds so both screens
      // operate on exactly the same inventory records.
      supabase.from("beds").select("id,bed_number,room_id,operational_status").eq("organization_id",organizationId).eq("property_id",pid),
      supabase.from("rooms").select("id,room_number,default_monthly_rent,default_deposit,status,floor_id").eq("organization_id",organizationId).eq("property_id",pid),
      supabase.from("floors").select("id,name").eq("organization_id",organizationId).eq("property_id",pid)
    ]);
    const loadError=r.error||a.error||b.error||roomResult.error||floorResult.error;
    if(loadError){setError(loadError.message);setLoading(false);return;}
    setResidents((r.data||[]) as Resident[]);setAllocations((a.data||[]) as Allocation[]);
    const roomMap=new Map((roomResult.data||[]).map(room=>[room.id,room]));
    setBedLabels(new Map((b.data||[]).flatMap(bed=>{const room=roomMap.get(bed.room_id);return room?[[bed.id,{room_number:String(room.room_number),bed_number:String(bed.bed_number)}] as const]:[]})));
    const floorMap=new Map((floorResult.data||[]).map(floor=>[floor.id,floor.name]));
    const activeBedIds=new Set(((a.data||[]) as Allocation[]).filter(al=>String(al.status).toLowerCase()==="active").map(al=>al.bed_id));
    const options:BedOption[]=(b.data||[]).flatMap(bed=>{
      const room=roomMap.get(bed.room_id);
      if(!room||String(room.status).toLowerCase()!=="active"||String(bed.operational_status).toLowerCase()!=="available"||activeBedIds.has(bed.id))return [];
      return [{id:bed.id,bed_number:bed.bed_number,room_id:bed.room_id,room_number:room.room_number,floor_name:floorMap.get(room.floor_id)||"Floor",default_monthly_rent:Number(room.default_monthly_rent||0),default_deposit:Number(room.default_deposit||0),operational_status:bed.operational_status,room_status:room.status}];
    });
    setBeds(options);
    const bedStatusSummary=(b.data||[]).reduce((acc:Record<string,number>,bed)=>{const key=String(bed.operational_status||"NULL").toLowerCase();acc[key]=(acc[key]||0)+1;return acc;},{});
    setInventoryInfo(`Inventory check: ${floorResult.data?.length||0} floors, ${roomResult.data?.length||0} rooms, ${b.data?.length||0} beds; ${options.length} eligible. Bed statuses: ${Object.entries(bedStatusSummary).map(([k,v])=>`${k}=${v}`).join(", ")||"none"}.`);
    setLoading(false);
  },[organizationId]);
  useEffect(()=>{void load();},[load]);

  const activeByResident=useMemo(()=>new Map(allocations.filter(a=>String(a.status).toLowerCase()==="active").map(a=>[a.resident_id,a])),[allocations]);
  const filtered=useMemo(()=>residents.filter(r=>(r.full_name+" "+r.phone+" "+(r.email||"")).toLowerCase().includes(search.toLowerCase())),[residents,search]);
  const chooseBed=(id:string)=>{const bed=beds.find(b=>b.id===id);setForm(v=>({...v,bed_id:id,monthly_rent:bed?String(bed.default_monthly_rent):v.monthly_rent,security_deposit:bed?String(bed.default_deposit):v.security_deposit}));};

  const startEdit=(resident:Resident)=>{
    setEditingResident(resident);
    setEditForm({full_name:resident.full_name,phone:resident.phone,whatsapp_number:resident.whatsapp_number||"",email:resident.email||"",emergency_contact_phone:resident.emergency_contact_phone||"",govt_id_type:resident.govt_id_type||"",govt_id_number:resident.govt_id_number||"",joining_date:resident.joining_date});
    setError("");setSuccess("");setShowForm(false);
  };
  const saveEdit=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase||!organizationId||!editingResident)return;
    setSaving(true);setError("");setSuccess("");
    const {error:saveError}=await supabase.rpc("update_resident_profile",{p_organization_id:organizationId,p_resident_id:editingResident.id,p_full_name:editForm.full_name.trim(),p_phone:editForm.phone.trim(),p_whatsapp_number:editForm.whatsapp_number.trim(),p_email:editForm.email.trim(),p_emergency_contact_phone:editForm.emergency_contact_phone.trim(),p_govt_id_type:editForm.govt_id_type,p_govt_id_number:editForm.govt_id_number.trim(),p_joining_date:editForm.joining_date});
    if(saveError)setError(saveError.message);else{setSuccess("Resident details updated.");setEditingResident(null);await load();}
    setSaving(false);
  };
  const archiveResident=async(resident:Resident)=>{
    if(!supabase||!organizationId)return;
    if(!window.confirm(`Archive ${resident.full_name}? This hides the resident from active operations and releases any active bed, while preserving rent, payment, deposit and receipt history.`))return;
    setSaving(true);setError("");setSuccess("");
    const {error:archiveError}=await supabase.rpc("archive_resident",{p_organization_id:organizationId,p_resident_id:resident.id});
    if(archiveError)setError(archiveError.message);else{setSuccess("Resident archived and active bed allocation closed. Financial history was preserved.");await load();}
    setSaving(false);
  };

  const submit=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase||!organizationId||!propertyId)return;
    const rent=Number(form.monthly_rent),deposit=Number(form.security_deposit),billing=Number(form.billing_day);
    if(!form.bed_id){setError("Select an available bed.");return;}
    if(!Number.isFinite(rent)||rent<0||!Number.isFinite(deposit)||deposit<0||!Number.isInteger(billing)||billing<1||billing>28){setError("Enter valid rent, one-time security deposit and billing day.");return;}
    setSaving(true);setError("");setSuccess("");
    const {data:created,error:rpcError}=await supabase.rpc("create_resident_with_allocation",{p_organization_id:organizationId,p_property_id:propertyId,p_room_id:beds.find(b=>b.id===form.bed_id)?.room_id,p_bed_id:form.bed_id,p_full_name:form.full_name.trim(),p_phone:form.phone.trim(),p_whatsapp_number:form.whatsapp_number.trim(),p_email:form.email.trim(),p_joining_date:form.joining_date,p_monthly_rent:rent,p_security_deposit:deposit,p_billing_day:billing});
    if(rpcError)setError(rpcError.message);
    else{
      const residentId=(created as {resident_id?:string}|null)?.resident_id;
      let photoPath="";
      if(govtIdPhoto&&residentId){
        const ext=govtIdPhoto.type==="image/png"?"png":govtIdPhoto.type==="image/webp"?"webp":"jpg";
        photoPath=`${organizationId}/${residentId}/government-id.${ext}`;
        const {error:uploadError}=await supabase.storage.from("resident-identity").upload(photoPath,govtIdPhoto,{upsert:true,contentType:govtIdPhoto.type});
        if(uploadError){setError(`Resident registered, but ID photograph upload failed: ${uploadError.message}`);setSaving(false);await load();return;}
      }
      const {error:detailsError}=await supabase.rpc("update_resident_optional_details",{p_organization_id:organizationId,p_resident_id:residentId,p_emergency_contact_phone:form.emergency_contact_phone.trim(),p_govt_id_type:form.govt_id_type,p_govt_id_number:form.govt_id_number.trim(),p_govt_id_photo_path:photoPath});
      if(detailsError)setError(`Resident registered, but ID and emergency contact details could not be saved: ${detailsError.message}`);
      else setSuccess("Resident registered and bed allocated. Government ID and emergency contact details saved; security deposit remains one-time.");
      setShowForm(false);setGovtIdPhoto(null);setForm({full_name:"",phone:"",whatsapp_number:"",email:"",emergency_contact_phone:"",govt_id_type:"",govt_id_number:"",joining_date:new Date().toISOString().slice(0,10),bed_id:"",monthly_rent:"",security_deposit:"",billing_day:"5"});await load();
    }
    setSaving(false);
  };

  return <section className="module-page residents-page">
    <div className="page-heading"><div><div className="eyebrow">{propertyName.toUpperCase()} / PEOPLE</div><h1>Residents</h1><p>Register residents, assign beds and manage active stays.</p></div>{canManage&&<button className="primary-button" onClick={()=>{setShowForm(v=>!v);setError("");setSuccess("");}}><UserPlus size={16}/>{showForm?"Close form":"Register resident"}</button>}</div>
    <div className="rooms-stats-grid residents-stats"><div className="rooms-stat-card"><span>Total residents</span><strong>{residents.length}</strong></div><div className="rooms-stat-card"><span>Active stays</span><strong>{allocations.length}</strong></div><div className="rooms-stat-card"><span>Available beds</span><strong>{beds.length}</strong></div></div>
    {error&&<div className="rooms-alert rooms-alert-error" role="alert">{error}</div>}{success&&<div className="rooms-alert rooms-alert-success" role="status">{success}</div>}
    {editingResident&&<form className="module-form-card residents-form" onSubmit={saveEdit}>
      <div className="module-form-heading"><div><h2>Edit resident details</h2><p>Update resident contact and identity information.</p></div><button type="button" className="secondary-button" onClick={()=>setEditingResident(null)}><X size={14}/>Close</button></div>
      <div className="module-form-grid">
        <label>Full name *<input required maxLength={120} value={editForm.full_name} onChange={e=>setEditForm(v=>({...v,full_name:e.target.value}))}/></label>
        <label>Mobile number *<input required type="tel" maxLength={20} value={editForm.phone} onChange={e=>setEditForm(v=>({...v,phone:e.target.value}))}/></label>
        <label>WhatsApp number<input type="tel" maxLength={20} value={editForm.whatsapp_number} onChange={e=>setEditForm(v=>({...v,whatsapp_number:e.target.value}))}/></label>
        <label>Email address<input type="email" maxLength={254} value={editForm.email} onChange={e=>setEditForm(v=>({...v,email:e.target.value}))}/></label>
        <label>Emergency contact number<input type="tel" maxLength={20} value={editForm.emergency_contact_phone} onChange={e=>setEditForm(v=>({...v,emergency_contact_phone:e.target.value}))}/></label>
        <label>Government ID type<select value={editForm.govt_id_type} onChange={e=>setEditForm(v=>({...v,govt_id_type:e.target.value}))}><option value="">Not provided</option><option value="Aadhaar">Aadhaar</option><option value="Driving Licence">Driving Licence</option><option value="Voter ID">Voter ID</option><option value="Passport">Passport</option><option value="Other">Other</option></select></label>
        <label>Government ID number<input maxLength={80} value={editForm.govt_id_number} onChange={e=>setEditForm(v=>({...v,govt_id_number:e.target.value}))}/></label>
        <label>Joining date<input required type="date" value={editForm.joining_date} onChange={e=>setEditForm(v=>({...v,joining_date:e.target.value}))}/></label>
      </div>
      <div className="module-form-actions"><button className="primary-button" disabled={saving}><Save size={15}/>{saving?"Saving…":"Save changes"}</button></div>
    </form>}
    {showForm&&<form className="module-form-card residents-form" onSubmit={submit}>
      <div className="module-form-heading"><div><h2>New resident and bed allocation</h2><p>Resident details and allocation are saved together.</p></div><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}><X size={14}/>Close</button></div>
      <div className="module-form-grid">
        <label>Full name *<input required maxLength={120} value={form.full_name} onChange={e=>setForm(v=>({...v,full_name:e.target.value}))}/></label>
        <label>Mobile number *<input required type="tel" maxLength={20} value={form.phone} onChange={e=>setForm(v=>({...v,phone:e.target.value}))}/></label>
        <label>WhatsApp number<input type="tel" maxLength={20} value={form.whatsapp_number} onChange={e=>setForm(v=>({...v,whatsapp_number:e.target.value}))}/></label>
        <label>Email address<input type="email" maxLength={254} value={form.email} onChange={e=>setForm(v=>({...v,email:e.target.value}))}/></label>
        <label>Emergency contact number<input type="tel" maxLength={20} value={form.emergency_contact_phone} onChange={e=>setForm(v=>({...v,emergency_contact_phone:e.target.value}))}/></label>
        <label>Government ID type<select value={form.govt_id_type} onChange={e=>setForm(v=>({...v,govt_id_type:e.target.value}))}><option value="">Select ID type</option><option value="Aadhaar">Aadhaar</option><option value="Driving Licence">Driving Licence</option><option value="Voter ID">Voter ID</option><option value="Passport">Passport</option><option value="Other">Other</option></select></label>
        <label>Government ID number<input maxLength={80} value={form.govt_id_number} onChange={e=>setForm(v=>({...v,govt_id_number:e.target.value}))}/></label>
        <label>Government ID photograph <small>JPG, PNG or WEBP · max 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&(file.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))){setError("Choose a JPG, PNG or WEBP image up to 5 MB.");e.target.value="";setGovtIdPhoto(null);return;}setError("");setGovtIdPhoto(file);}}/></label>
        <label>Joining date *<input required type="date" value={form.joining_date} onChange={e=>setForm(v=>({...v,joining_date:e.target.value}))}/></label>
        <label>Available bed *<select required value={form.bed_id} onChange={e=>chooseBed(e.target.value)}><option value="">Select a bed</option>{beds.map(b=><option key={b.id} value={b.id}>Room {b.room_number} · Bed {b.bed_number} · {b.floor_name}</option>)}</select></label>
        <label>Monthly rent (₹) *<input required type="number" min="0" step="0.01" value={form.monthly_rent} onChange={e=>setForm(v=>({...v,monthly_rent:e.target.value}))}/></label>
        <label>Security deposit (₹) — one-time<input required type="number" min="0" step="0.01" value={form.security_deposit} onChange={e=>setForm(v=>({...v,security_deposit:e.target.value}))}/><small>Agreed once at move-in. Not included in monthly rent.</small></label>
        <label>Monthly rent due day<input required type="number" min="1" max="28" value={form.billing_day} onChange={e=>setForm(v=>({...v,billing_day:e.target.value}))}/></label>
      </div>
      <div className="module-form-actions"><button className="primary-button" disabled={saving||!beds.length}><Save size={15}/>{saving?"Saving resident…":"Register and allocate bed"}</button></div>
      {!beds.length&&<p className="rooms-inline-note">{inventoryInfo||"No available beds found."} Check Rooms & Beds and confirm the bed is marked Available in an Active room.</p>}
    </form>}
    <div className="residents-list-panel">
      <div className="residents-list-toolbar"><div><h2>Resident directory</h2><p>{filtered.length} of {residents.length} residents</p></div><div className="residents-search"><Search size={16}/><input aria-label="Search residents" placeholder="Search name, phone or email" value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>Refresh</button></div>
      {loading?<div className="rooms-loading">Loading residents…</div>:filtered.length===0?<div className="rooms-empty"><Users size={24}/><strong>{residents.length?"No residents match your search":"No residents registered yet"}</strong><span>Use Register resident to add your first resident and assign an available bed.</span></div>:
      <div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Resident</th><th>Contact</th><th>Bed allocation</th><th>Joining date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map(r=>{const a=activeByResident.get(r.id);const b=a?bedLabels.get(a.bed_id):undefined;return <tr key={r.id}><td><strong>{r.full_name}</strong><small>{r.email||"No email provided"}</small></td><td>{r.phone}{r.whatsapp_number&&<small>WhatsApp: {r.whatsapp_number}</small>}</td><td>{a?<><strong>Room {b?.room_number||"—"} · Bed {b?.bed_number||"—"}</strong><small>₹{Number(a.monthly_rent).toLocaleString("en-IN")}/month</small></>:"No active allocation"}</td><td>{new Date(r.joining_date+"T00:00:00").toLocaleDateString("en-IN")}</td><td><span className={"status-chip "+(r.status==="active"?"status-active":"status-planned")}>{r.status.replace("_"," ")}</span></td><td><div className="resident-row-actions"><button type="button" className="secondary-button" onClick={()=>startEdit(r)} disabled={saving}><Pencil size={13}/>Edit</button>{r.status!=="archived"&&<button type="button" className="secondary-button" onClick={()=>void archiveResident(r)} disabled={saving}><Trash2 size={13}/>Archive</button>}</div></td></tr>})}</tbody></table></div>}
    </div>
  </section>;
}
