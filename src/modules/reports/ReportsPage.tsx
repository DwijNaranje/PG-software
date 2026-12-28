import {useCallback,useEffect,useMemo,useState,type FormEvent} from "react";
import {Download,Plus,RefreshCw,TrendingDown,TrendingUp,Wallet,Building2} from "lucide-react";
import {useAuth} from "../../auth/AuthProvider";
import {supabase} from "../../lib/supabase";
type Invoice={id:string;resident_id:string;billing_month:string;due_date:string;total_amount:number;status:string};
type Payment={id:string;resident_id:string;amount:number;payment_date:string;status:string;payment_method:string;receipt_number:string};\ntype PaymentAllocation={invoice_id:string;allocated_amount:number;payment_id:string};
type Expense={id:string;category:string;description:string|null;amount:number;expense_date:string;payment_method:string|null};
type Deposit={id:string;agreed_amount:number};
type DepositTx={deposit_id:string;transaction_type:string;amount:number};
type Bed={id:string;operational_status:string};
type Allocation={id:string;resident_id:string;bed_id:string;status:string;monthly_rent:number};
type Resident={id:string;full_name:string;status:string};
const money=(v:number)=>"₹"+Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const monthNow=()=>new Date().toISOString().slice(0,7);
export function ReportsPage(){
 const {organizationId,organizationName}=useAuth();
 const [propertyId,setPropertyId]=useState("");
 const [month,setMonth]=useState(monthNow());
 const [invoices,setInvoices]=useState<Invoice[]>([]);const [payments,setPayments]=useState<Payment[]>([]);const [paymentAllocations,setPaymentAllocations]=useState<PaymentAllocation[]>([]);
 const [expenses,setExpenses]=useState<Expense[]>([]);const [deposits,setDeposits]=useState<Deposit[]>([]);
 const [depositTx,setDepositTx]=useState<DepositTx[]>([]);const [beds,setBeds]=useState<Bed[]>([]);
 const [allocations,setAllocations]=useState<Allocation[]>([]);const [residents,setResidents]=useState<Resident[]>([]);
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState("");
 const [form,setForm]=useState({category:"Maintenance",description:"",amount:"",date:new Date().toISOString().slice(0,10),method:"cash"});
 const load=useCallback(async()=>{
  if(!supabase||!organizationId){setError("Your account is not linked to a property.");setLoading(false);return;}
  setLoading(true);setError("");
  const prop=await supabase.from("properties").select("id").eq("organization_id",organizationId).eq("status","active").limit(1).maybeSingle();
  if(prop.error||!prop.data){setError(prop.error?.message||"No active property found.");setLoading(false);return;}
  setPropertyId(prop.data.id);
  const [i,p,pa,e,d,dt,b,a,r]=await Promise.all([
   supabase.from("rent_invoices").select("id,resident_id,billing_month,due_date,total_amount,status").eq("organization_id",organizationId),
   supabase.from("payments").select("id,resident_id,amount,payment_date,status,payment_method,receipt_number").eq("organization_id",organizationId),\n   supabase.from("payment_allocations").select("invoice_id,allocated_amount,payment_id").eq("organization_id",organizationId),
   supabase.from("expenses").select("id,category,description,amount,expense_date,payment_method").eq("organization_id",organizationId).eq("property_id",prop.data.id).order("expense_date",{ascending:false}),
   supabase.from("security_deposits").select("id,agreed_amount").eq("organization_id",organizationId),
   supabase.from("deposit_transactions").select("deposit_id,transaction_type,amount").eq("organization_id",organizationId),
   supabase.from("beds").select("id,operational_status").eq("organization_id",organizationId).eq("property_id",prop.data.id),
   supabase.from("resident_allocations").select("id,resident_id,bed_id,status,monthly_rent").eq("organization_id",organizationId).eq("property_id",prop.data.id),
   supabase.from("residents").select("id,full_name,status").eq("organization_id",organizationId).eq("property_id",prop.data.id)
  ]);
  const err=i.error||p.error||pa.error||e.error||d.error||dt.error||b.error||a.error||r.error;
  if(err){setError(err.message);setLoading(false);return;}
  setInvoices((i.data||[]) as Invoice[]);setPayments((p.data||[]) as Payment[]);setPaymentAllocations((pa.data||[]) as PaymentAllocation[]);setExpenses((e.data||[]) as Expense[]);
  setDeposits((d.data||[]) as Deposit[]);setDepositTx((dt.data||[]) as DepositTx[]);setBeds((b.data||[]) as Bed[]);
  setAllocations((a.data||[]) as Allocation[]);setResidents((r.data||[]) as Resident[]);setLoading(false);
 },[organizationId]);
 useEffect(()=>{void load();},[load]);
 const monthInvoices=useMemo(()=>invoices.filter(x=>x.billing_month.slice(0,7)===month),[invoices,month]);
 const monthPayments=useMemo(()=>payments.filter(x=>x.status==="confirmed"&&x.payment_date.slice(0,7)===month),[payments,month]);
 const monthExpenses=useMemo(()=>expenses.filter(x=>x.expense_date.slice(0,7)===month),[expenses,month]);
 const activeAllocations=allocations.filter(x=>x.status==="active");
 const activeResidents=residents.filter(x=>x.status==="active"||x.status==="notice_period");
 const occupiedBeds=new Set(activeAllocations.map(x=>x.bed_id)).size;
 const billed=monthInvoices.reduce((s,x)=>s+Number(x.total_amount),0);
 const collected=monthPayments.reduce((s,x)=>s+Number(x.amount),0);
 const spent=monthExpenses.reduce((s,x)=>s+Number(x.amount),0);
 const net=collected-spent;
 const outstanding=monthInvoices.reduce((s,inv)=>{
  const paid=payments.filter(p=>p.status==="confirmed"&&p.resident_id===inv.resident_id&&p.payment_date.slice(0,7)<=month).reduce((v,p)=>v+Number(p.amount),0);
  return s+Math.max(0,Number(inv.total_amount)-paid);
 },0);
 const depositLiability=deposits.reduce((s,d)=>{
  const tx=depositTx.filter(t=>t.deposit_id===d.id);
  const received=tx.filter(t=>t.transaction_type==="received").reduce((v,t)=>v+Number(t.amount),0);
  const refunded=tx.filter(t=>t.transaction_type==="refund"||t.transaction_type==="deduction").reduce((v,t)=>v+Number(t.amount),0);
  return s+Math.max(0,(received||Number(d.agreed_amount))-refunded);
 },0);
 const addExpense=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!organizationId||!propertyId)return;
  const amount=Number(form.amount);if(!Number.isFinite(amount)||amount<=0){setError("Enter an expense amount greater than zero.");return;}
  setSaving(true);setError("");setSuccess("");
  const {error:e2}=await supabase.from("expenses").insert({organization_id:organizationId,property_id:propertyId,category:form.category,description:form.description||null,amount,expense_date:form.date,payment_method:form.method});
  if(e2)setError(e2.message);else{setSuccess("Expense recorded.");setForm(v=>({...v,description:"",amount:""}));await load();}
  setSaving(false);
 };
 const exportCsv=()=>{
  const rows=[["Type","Date","Category / Reference","Amount (INR)","Status / Method"],
   ...monthInvoices.map(x=>["Rent invoice",x.billing_month,x.id,Number(x.total_amount),x.status]),
   ...monthPayments.map(x=>["Rent payment",x.payment_date,x.receipt_number,Number(x.amount),x.payment_method]),
   ...monthExpenses.map(x=>["Expense",x.expense_date,x.category+" "+(x.description||""),Number(x.amount),x.payment_method||""])];
  const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="property-report-"+month+".csv";a.click();URL.revokeObjectURL(url);
 };
 return <section className="module-page reports-page">
  <div className="page-heading"><div><div className="eyebrow">{organizationName?.toUpperCase()||"PROPERTY"} / ANALYTICS</div><h1>Dashboard & reports</h1><p>Track occupancy, rent collections, outstanding balances, refundable deposits and operating expenses.</p></div><div className="reports-heading-actions"><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>Refresh</button><button className="primary-button" onClick={exportCsv} disabled={loading}><Download size={14}/>Export CSV</button></div></div>
  {error&&<div className="module-alert" role="alert">{error}</div>}{success&&<div className="module-success" role="status">{success}</div>}
  <div className="reports-month"><label>Reporting month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><small>Rent and expense figures below are for the selected calendar month. Deposit liability is the current refundable balance.</small></div>
  <div className="rooms-stats-grid reports-stats">
   <div className="rooms-stat-card"><span>Occupied beds</span><strong>{occupiedBeds} / {beds.length}</strong><small>{beds.length?Math.round(occupiedBeds/beds.length*100):0}% occupancy</small></div>
   <div className="rooms-stat-card"><span>Active residents</span><strong>{activeResidents.length}</strong><small>Active and notice-period residents</small></div>
   <div className="rooms-stat-card"><span>Rent invoiced</span><strong>{money(billed)}</strong><small>{monthInvoices.length} invoices in {month}</small></div>
   <div className="rooms-stat-card"><span>Rent collected</span><strong>{money(collected)}</strong><small>{monthPayments.length} confirmed payments in {month}</small></div>
   <div className="rooms-stat-card"><span>Outstanding rent</span><strong>{money(outstanding)}</strong><small>Unpaid balance on selected-month invoices</small></div>
   <div className="rooms-stat-card"><span>Operating expenses</span><strong>{money(spent)}</strong><small>{monthExpenses.length} expenses recorded</small></div>
   <div className="rooms-stat-card"><span>Net cash movement</span><strong>{money(net)}</strong><small>Rent collections less expenses</small></div>
   <div className="rooms-stat-card"><span>Refundable deposits</span><strong>{money(depositLiability)}</strong><small>Deposit liability, not rent income</small></div>
  </div>
  <div className="reports-columns">
   <form className="module-form-card expense-form" onSubmit={addExpense}><div className="module-form-heading"><div><h2><Plus size={16}/> Record operating expense</h2><p>Record property running costs separately from rent and deposits.</p></div></div><div className="module-form-grid">
    <label>Category *<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>{["Maintenance","Electricity","Water","Internet","Cleaning","Staff salary","Supplies","Other"].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Amount (₹) *<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm(v=>({...v,amount:e.target.value}))}/></label>
    <label>Date *<input required type="date" value={form.date} onChange={e=>setForm(v=>({...v,date:e.target.value}))}/></label>
    <label>Payment method<select value={form.method} onChange={e=>setForm(v=>({...v,method:e.target.value}))}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
    <label className="expense-description">Description<input value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))} placeholder="Add a note (optional)"/></label>
   </div><div className="module-form-actions"><button className="primary-button" disabled={saving}>{saving?"Saving…":"Save expense"}</button></div></form>
   <section className="panel reports-summary"><div className="panel-heading"><div><h2>Monthly financial summary</h2><p>{month} · INR</p></div><Wallet size={18}/></div><div className="reports-summary-row"><span><TrendingUp size={15}/> Rent collections</span><strong>{money(collected)}</strong></div><div className="reports-summary-row"><span><TrendingDown size={15}/> Operating expenses</span><strong>{money(spent)}</strong></div><div className="reports-summary-row reports-net"><span>Net cash movement</span><strong>{money(net)}</strong></div><p className="module-footnote">Security deposits and refunds are excluded from rent income and net operating cash movement.</p></section>
  </div>
  <section className="residents-list-panel reports-expenses"><div className="residents-list-toolbar"><div><h2>Expense history</h2><p>{monthExpenses.length} expense entries for {month}</p></div></div>{loading?<div className="module-loading">Loading reports…</div>:monthExpenses.length===0?<div className="module-empty"><Building2 size={24}/><h2>No expenses for this month</h2><p>Record an operating expense to start tracking property costs.</p></div>:<div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Method</th><th>Amount</th></tr></thead><tbody>{monthExpenses.map(x=><tr key={x.id}><td>{new Date(x.expense_date+"T00:00:00").toLocaleDateString("en-IN")}</td><td><strong>{x.category}</strong></td><td>{x.description||"—"}</td><td>{x.payment_method||"—"}</td><td><strong>{money(Number(x.amount))}</strong></td></tr>)}</tbody></table></div>}</section>
  <section className="residents-list-panel reports-collections"><div className="residents-list-toolbar"><div><h2>Rent collection details</h2><p>{monthPayments.length} confirmed payments in {month}</p></div></div>{monthPayments.length===0?<div className="module-empty"><Wallet size={24}/><h2>No rent collections this month</h2></div>:<div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Receipt</th><th>Date</th><th>Resident ID</th><th>Method</th><th>Amount</th></tr></thead><tbody>{monthPayments.map(x=><tr key={x.id}><td>{x.receipt_number}</td><td>{new Date(x.payment_date).toLocaleDateString("en-IN")}</td><td>{x.resident_id.slice(0,8)}</td><td>{x.payment_method}</td><td><strong>{money(Number(x.amount))}</strong></td></tr>)}</tbody></table></div>}</section>
 </section>;
}
