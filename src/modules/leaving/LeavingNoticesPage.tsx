import { useCallback,useEffect,useMemo,useState,type FormEvent } from "react";
import { CalendarClock, CheckCircle2, ClipboardList, LogOut, Plus, RefreshCw } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Resident={id:string;full_name:string;phone:string;status:string;joining_date:string};
type Allocation={id:string;resident_id:string;room_id:string;bed_id:string;start_date:string;monthly_rent:number;security_deposit_amount:number;status:string};
type Notice={id:string;resident_id:string;allocation_id:string;informed_date:string;expected_leaving_date:string;reason:string|null;notice_status:string};
type Checkout={id:string;resident_id:string;allocation_id:string;actual_leaving_date:string;pending_rent:number;deposit_refund:number;deductions:number;created_at:string};
type Room={id:string;room_number:string};type Bed={id:string;bed_number:string};
const money=(v:number)=>"₹"+Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const today=()=>new Date().toISOString().slice(0,10);
export function LeavingNoticesPage(){
 const {organizationId,organizationName}=useAuth();
 const [residents,setResidents]=useState<Resident[]>([]);const [allocations,setAllocations]=useState<Allocation[]>([]);
 const [notices,setNotices]=useState<Notice[]>([]);const [checkouts,setCheckouts]=useState<Checkout[]>([]);
 const [rooms,setRooms]=useState<Room[]>([]);const [beds,setBeds]=useState<Bed[]>([]);
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState("");
 const [showNotice,setShowNotice]=useState(false);const [noticeForm,setNoticeForm]=useState({resident_id:"",informed_date:today(),expected_leaving_date:"",reason:""});
 const [checkoutTarget,setCheckoutTarget]=useState<{resident:Resident;allocation:Allocation}|null>(null);
 const [checkoutForm,setCheckoutForm]=useState({date:today(),deductions:"0",notes:""});
 const load=useCallback(async()=>{
  if(!supabase||!organizationId){setError("Your account is not linked to a property.");setLoading(false);return;}
  setLoading(true);setError("");
  const [r,a,n,c,rm,b]=await Promise.all([
   supabase.from("residents").select("id,full_name,phone,status,joining_date").eq("organization_id",organizationId),
   supabase.from("resident_allocations").select("id,resident_id,room_id,bed_id,start_date,monthly_rent,security_deposit_amount,status").eq("organization_id",organizationId),
   supabase.from("leaving_notices").select("id,resident_id,allocation_id,informed_date,expected_leaving_date,reason,notice_status").eq("organization_id",organizationId).order("expected_leaving_date"),
   supabase.from("resident_checkouts").select("id,resident_id,allocation_id,actual_leaving_date,pending_rent,deposit_refund,deductions,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("rooms").select("id,room_number").eq("organization_id",organizationId),
   supabase.from("beds").select("id,bed_number").eq("organization_id",organizationId)
  ]);
  const err=r.error||a.error||n.error||c.error||rm.error||b.error;
  if(err){setError(err.message);setLoading(false);return;}
  setResidents((r.data||[]) as Resident[]);setAllocations((a.data||[]) as Allocation[]);setNotices((n.data||[]) as Notice[]);setCheckouts((c.data||[]) as Checkout[]);setRooms((rm.data||[]) as Room[]);setBeds((b.data||[]) as Bed[]);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{void load();},[load]);
 const residentMap=useMemo(()=>new Map(residents.map(x=>[x.id,x])),[residents]);
 const roomMap=useMemo(()=>new Map(rooms.map(x=>[x.id,x.room_number])),[rooms]);
 const bedMap=useMemo(()=>new Map(beds.map(x=>[x.id,x.bed_number])),[beds]);
 const active=useMemo(()=>allocations.filter(a=>a.status==="active").flatMap(a=>{const resident=residentMap.get(a.resident_id);return resident&&(resident.status==="active"||resident.status==="notice_period")?[{allocation:a,resident}]:[]}),[allocations,residentMap]);
 const noticeByAllocation=useMemo(()=>new Map(notices.filter(n=>n.notice_status!=="withdrawn"&&n.notice_status!=="completed").map(n=>[n.allocation_id,n])),[notices]);
 const submitNotice=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!organizationId)return;
  const target=active.find(x=>x.resident.id===noticeForm.resident_id);
  if(!target){setError("Select a resident with an active bed allocation.");return;}
  if(noticeForm.expected_leaving_date<noticeForm.informed_date){setError("Expected leaving date cannot be before notice date.");return;}
  setSaving(true);setError("");setSuccess("");
  const {error:e2}=await supabase.from("leaving_notices").insert({organization_id:organizationId,resident_id:target.resident.id,allocation_id:target.allocation.id,informed_date:noticeForm.informed_date,expected_leaving_date:noticeForm.expected_leaving_date,reason:noticeForm.reason||null,notice_status:"submitted"});
  if(e2)setError(e2.message);else{setSuccess("Leaving notice recorded.");setShowNotice(false);setNoticeForm({resident_id:"",informed_date:today(),expected_leaving_date:"",reason:""});await load();}
  setSaving(false);
 };
 const updateNotice=async(notice:Notice,status:"approved"|"withdrawn")=>{
  if(!supabase||!organizationId)return;setError("");setSuccess("");
  const {error:e}=await supabase.from("leaving_notices").update({notice_status:status}).eq("id",notice.id).eq("organization_id",organizationId);
  if(e)setError(e.message);else{setSuccess(status==="approved"?"Notice approved.":"Notice withdrawn.");await load();}
 };
 const completeCheckout=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!organizationId||!checkoutTarget)return;
  setSaving(true);setError("");setSuccess("");
  const {data,error:e2}=await supabase.rpc("complete_resident_checkout",{p_organization_id:organizationId,p_resident_id:checkoutTarget.resident.id,p_allocation_id:checkoutTarget.allocation.id,p_actual_leaving_date:checkoutForm.date,p_deductions:Number(checkoutForm.deductions),p_inspection_notes:checkoutForm.notes});
  if(e2)setError(e2.message);else{const result=data as {pending_rent:number;deposit_refund:number};setSuccess("Checkout completed. Pending rent: "+money(result.pending_rent)+". Deposit refund recorded separately: "+money(result.deposit_refund)+".");setCheckoutTarget(null);await load();}
  setSaving(false);
 };
 const activeNotices=notices.filter(n=>n.notice_status==="submitted"||n.notice_status==="approved");
 return <section className="module-page leaving-page">
  <div className="page-heading"><div><div className="eyebrow">{organizationName?.toUpperCase()||"PROPERTY"} / RESIDENT MOVEMENT</div><h1>Leaving notices & checkout</h1><p>Track move-out dates, approve notices and close resident stays with a separate deposit settlement.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>Refresh</button></div>
  {error&&<div className="module-alert" role="alert">{error}</div>}{success&&<div className="module-success" role="status">{success}</div>}
  <div className="rooms-stats-grid leaving-stats"><div className="rooms-stat-card"><span>Active stays</span><strong>{active.length}</strong><small>Residents currently allocated</small></div><div className="rooms-stat-card"><span>Open notices</span><strong>{activeNotices.length}</strong><small>Submitted or approved</small></div><div className="rooms-stat-card"><span>Completed checkouts</span><strong>{checkouts.length}</strong><small>Historical move-outs</small></div></div>
  <div className="leaving-toolbar"><div><h2>Active residents</h2><p>Record a notice or complete a move-out for an active stay.</p></div><button className="primary-button" onClick={()=>setShowNotice(v=>!v)}><Plus size={15}/>Record leaving notice</button></div>
  {showNotice&&<form className="module-form-card leaving-form" onSubmit={submitNotice}><div className="module-form-heading"><div><h2>New leaving notice</h2><p>Record the resident's intended move-out date.</p></div><button type="button" className="secondary-button" onClick={()=>setShowNotice(false)}>Close</button></div><div className="module-form-grid"><label>Resident *<select required value={noticeForm.resident_id} onChange={e=>setNoticeForm(v=>({...v,resident_id:e.target.value}))}><option value="">Select resident</option>{active.map(x=><option key={x.resident.id} value={x.resident.id}>{x.resident.full_name} · {x.resident.phone}</option>)}</select></label><label>Notice date *<input required type="date" value={noticeForm.informed_date} onChange={e=>setNoticeForm(v=>({...v,informed_date:e.target.value}))}/></label><label>Expected leaving date *<input required min={noticeForm.informed_date} type="date" value={noticeForm.expected_leaving_date} onChange={e=>setNoticeForm(v=>({...v,expected_leaving_date:e.target.value}))}/></label><label>Reason<textarea value={noticeForm.reason} onChange={e=>setNoticeForm(v=>({...v,reason:e.target.value}))}/></label></div><div className="module-form-actions"><button className="primary-button" disabled={saving}>Save notice</button></div></form>}
  <div className="residents-list-panel leaving-residents"><div className="residents-list-toolbar"><div><h2>Resident stays</h2><p>{active.length} active allocations</p></div></div>{loading?<div className="module-loading">Loading residents…</div>:active.length===0?<div className="module-empty"><ClipboardList size={25}/><h2>No active residents</h2></div>:<div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Resident</th><th>Bed</th><th>Monthly rent</th><th>Notice</th><th>Expected move-out</th><th>Action</th></tr></thead><tbody>{active.map(({resident,allocation})=>{const n=noticeByAllocation.get(allocation.id);return <tr key={allocation.id}><td><strong>{resident.full_name}</strong><small>{resident.phone}</small></td><td>Room {roomMap.get(allocation.room_id)||"—"} · Bed {bedMap.get(allocation.bed_id)||"—"}</td><td>{money(allocation.monthly_rent)}</td><td><span className="status-chip status-planned">{n?.notice_status||"Not submitted"}</span></td><td>{n?new Date(n.expected_leaving_date+"T00:00:00").toLocaleDateString("en-IN"):"—"}</td><td className="leaving-actions">{n?.notice_status==="submitted"&&<button className="secondary-button" onClick={()=>void updateNotice(n,"approved")}>Approve</button>}{n&&<button className="secondary-button" onClick={()=>void updateNotice(n,"withdrawn")}>Withdraw</button>}<button className="primary-button" onClick={()=>{setCheckoutTarget({resident,allocation});setCheckoutForm({date:today(),deductions:"0",notes:""});}}>Checkout</button></td></tr>})}</tbody></table></div>}</div>
  {checkoutTarget&&<form className="module-form-card checkout-form" onSubmit={completeCheckout}><div className="module-form-heading"><div><h2>Complete checkout</h2><p>{checkoutTarget.resident.full_name} · Room {roomMap.get(checkoutTarget.allocation.room_id)||"—"} / Bed {bedMap.get(checkoutTarget.allocation.bed_id)||"—"}</p></div><button type="button" className="secondary-button" onClick={()=>setCheckoutTarget(null)}>Close</button></div><div className="module-form-grid"><label>Actual leaving date *<input type="date" required value={checkoutForm.date} onChange={e=>setCheckoutForm(v=>({...v,date:e.target.value}))}/></label><label>Maintenance deductions (₹)<input type="number" required min="0" max={checkoutTarget.allocation.security_deposit_amount} step="0.01" value={checkoutForm.deductions} onChange={e=>setCheckoutForm(v=>({...v,deductions:e.target.value}))}/><small>Move-in deposit: {money(checkoutTarget.allocation.security_deposit_amount)} · Refund to resident: {money(Math.max(0,checkoutTarget.allocation.security_deposit_amount-Number(checkoutForm.deductions||0)))}</small></label><label className="checkout-notes">Inspection / handover notes<textarea value={checkoutForm.notes} onChange={e=>setCheckoutForm(v=>({...v,notes:e.target.value}))}/></label></div><p className="module-footnote">The owner or manager sets maintenance deductions at checkout. The remaining security deposit is refundable to the resident. For example: ₹5,000 deposit − ₹1,500 deductions = ₹3,500 refund. Rent due is calculated separately.</p><div className="module-form-actions"><button className="primary-button" disabled={saving}><CheckCircle2 size={15}/>{saving?"Completing…":"Confirm checkout"}</button></div></form>}
  <div className="residents-list-panel checkout-history"><div className="residents-list-toolbar"><div><h2>Checkout history</h2><p>Completed resident exits and financial settlement</p></div></div>{checkouts.length===0?<div className="module-empty"><LogOut size={24}/><h2>No completed checkouts</h2></div>:<div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Resident</th><th>Leaving date</th><th>Pending rent</th><th>Deposit refund</th><th>Deductions</th></tr></thead><tbody>{checkouts.map(c=><tr key={c.id}><td><strong>{residentMap.get(c.resident_id)?.full_name||"Resident"}</strong></td><td>{new Date(c.actual_leaving_date+"T00:00:00").toLocaleDateString("en-IN")}</td><td>{money(c.pending_rent)}</td><td>{money(c.deposit_refund)}</td><td>{money(c.deductions)}</td></tr>)}</tbody></table></div>}</div>
 </section>;
}
