import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarDays, Download, Plus, RefreshCw, ReceiptIndianRupee, Wallet } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Invoice = { id:string; resident_id:string; allocation_id:string; invoice_number:string; billing_month:string; issue_date:string; due_date:string; total_amount:number; status:string };
type Resident = { id:string; full_name:string; phone:string };
type PaymentAllocation = { invoice_id:string; allocated_amount:number; payment_id:string };
type Payment = { id:string; resident_id:string; receipt_number:string; amount:number; payment_method:string; transaction_reference:string|null; payment_date:string; status:string };
const money=(value:number)=>"₹"+Number(value||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const monthNow=()=>new Date().toISOString().slice(0,7)+"-01";

export function RentPaymentsPage(){
  const {organizationId,organizationName}=useAuth();
  const [propertyId,setPropertyId]=useState("");
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [residents,setResidents]=useState<Resident[]>([]);
  const [payments,setPayments]=useState<Payment[]>([]);
  const [paymentAllocations,setPaymentAllocations]=useState<PaymentAllocation[]>([]);
  const [month,setMonth]=useState(monthNow());
  const [filter,setFilter]=useState("all");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [selectedInvoice,setSelectedInvoice]=useState<Invoice|null>(null);
  const [form,setForm]=useState({amount:"",method:"upi",reference:"",date:new Date().toISOString().slice(0,10),notes:""});

  const load=useCallback(async()=>{
    if(!supabase||!organizationId){setError("Your account is not linked to a property.");setLoading(false);return;}
    setLoading(true);setError("");
    const property=await supabase.from("properties").select("id").eq("organization_id",organizationId).eq("status","active").limit(1).maybeSingle();
    if(property.error||!property.data){setError(property.error?.message||"No active property is configured.");setLoading(false);return;}
    setPropertyId(property.data.id);
    const [r,i,p,pa]=await Promise.all([
      supabase.from("residents").select("id,full_name,phone").eq("organization_id",organizationId).eq("property_id",property.data.id),
      supabase.from("rent_invoices").select("id,resident_id,allocation_id,invoice_number,billing_month,issue_date,due_date,total_amount,status").eq("organization_id",organizationId).order("due_date",{ascending:false}),
      supabase.from("payments").select("id,resident_id,receipt_number,amount,payment_method,transaction_reference,payment_date,status").eq("organization_id",organizationId).order("payment_date",{ascending:false}),
      supabase.from("payment_allocations").select("invoice_id,allocated_amount,payment_id").eq("organization_id",organizationId)
    ]);
    const e=r.error||i.error||p.error||pa.error;
    if(e){setError(e.message);setLoading(false);return;}
    setResidents((r.data||[]) as Resident[]);setInvoices((i.data||[]) as Invoice[]);
    setPayments((p.data||[]) as Payment[]);setPaymentAllocations((pa.data||[]) as PaymentAllocation[]);
    setLoading(false);
  },[organizationId]);
  useEffect(()=>{void load();},[load]);

  const residentMap=useMemo(()=>new Map(residents.map(r=>[r.id,r])),[residents]);
  const paidByInvoice=useMemo(()=>{
    const map=new Map<string,number>();
    const confirmed=new Set(payments.filter(p=>p.status==="confirmed").map(p=>p.id));
    paymentAllocations.forEach(a=>{if(confirmed.has(a.payment_id))map.set(a.invoice_id,(map.get(a.invoice_id)||0)+Number(a.allocated_amount));});
    return map;
  },[payments,paymentAllocations]);
  const filtered=useMemo(()=>invoices.filter(i=>{
    if(filter==="all")return true;
    const paid=paidByInvoice.get(i.id)||0;
    if(filter==="paid")return paid>=Number(i.total_amount);
    if(filter==="partial")return paid>0&&paid<Number(i.total_amount);
    if(filter==="overdue")return paid<Number(i.total_amount)&&i.due_date<new Date().toISOString().slice(0,10);
    return paid===0;
  }),[invoices,filter,paidByInvoice]);
  const totals=useMemo(()=>{
    const billed=invoices.reduce((s,i)=>s+Number(i.total_amount),0);
    const collected=payments.filter(p=>p.status==="confirmed").reduce((s,p)=>s+Number(p.amount),0);
    return {billed,collected,outstanding:Math.max(0,billed-invoices.reduce((s,i)=>s+(paidByInvoice.get(i.id)||0),0))};
  },[invoices,payments,paidByInvoice]);
  const generate=async()=>{
    if(!supabase||!organizationId)return;
    setSaving(true);setError("");setSuccess("");
    const {data,error:e}=await supabase.rpc("generate_monthly_rent_invoices",{p_organization_id:organizationId,p_billing_month:month});
    if(e)setError(e.message);else{setSuccess(`${Number((data as {created?:number})?.created||0)} rent invoice(s) generated for ${new Date(month+"T00:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})}. Existing invoices were not duplicated.`);await load();}
    setSaving(false);
  };
  const openPayment=(invoice:Invoice)=>{
    const balance=Number(invoice.total_amount)-(paidByInvoice.get(invoice.id)||0);
    setSelectedInvoice(invoice);setForm({amount:String(balance),method:"upi",reference:"",date:new Date().toISOString().slice(0,10),notes:""});
    setError("");setSuccess("");
  };
  const recordPayment=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase||!organizationId||!selectedInvoice)return;
    const amount=Number(form.amount),balance=Number(selectedInvoice.total_amount)-(paidByInvoice.get(selectedInvoice.id)||0);
    if(!Number.isFinite(amount)||amount<=0||amount>balance){setError(`Enter an amount greater than zero and no more than the outstanding balance ${money(balance)}.`);return;}
    setSaving(true);setError("");setSuccess("");
    const key=crypto.randomUUID();
    const {data,error:e2}=await supabase.rpc("record_manual_rent_payment",{p_organization_id:organizationId,p_resident_id:selectedInvoice.resident_id,p_invoice_id:selectedInvoice.id,p_amount:amount,p_payment_method:form.method,p_transaction_reference:form.reference,p_payment_date:new Date(form.date+"T12:00:00+05:30").toISOString(),p_idempotency_key:key,p_notes:form.notes});
    if(e2)setError(e2.message);else{const receipt=(data as {receipt_number?:string})?.receipt_number;setSuccess(`Payment recorded. Receipt: ${receipt||"generated"}.`);setSelectedInvoice(null);await load();}
    setSaving(false);
  };
  const printReceipt=(payment:Payment)=>{
    const resident=residentMap.get(payment.resident_id);
    const win=window.open("","_blank","width=720,height=800");
    if(!win){setError("Allow pop-ups to print the receipt.");return;}
    win.document.write(`<!doctype html><html><head><title>${payment.receipt_number}</title><style>body{font:15px Arial;padding:40px;color:#24364b}.receipt{max-width:560px;margin:auto;border:1px solid #ddd;padding:32px}h1{font-size:22px}small{color:#667}</style></head><body><div class="receipt"><h1>${organizationName||"Property"} · Rent receipt</h1><p><b>Receipt:</b> ${payment.receipt_number}</p><p><b>Resident:</b> ${resident?.full_name||"Resident"}</p><p><b>Mobile:</b> ${resident?.phone||"—"}</p><p><b>Date:</b> ${new Date(payment.payment_date).toLocaleString("en-IN")}</p><p><b>Amount:</b> ${money(Number(payment.amount))}</p><p><b>Method:</b> ${payment.payment_method.replace("_"," ")}</p><p><b>Reference:</b> ${payment.transaction_reference||"—"}</p><hr/><p>Received towards monthly rent. Security deposit is recorded separately.</p></div><script>window.onload=()=>window.print()<\/script></body></html>`);
    win.document.close();
  };

  return <section className="module-page rent-page">
    <div className="page-heading"><div><div className="eyebrow">{organizationName?.toUpperCase()||"PROPERTY"} / FINANCE</div><h1>Rent & payments</h1><p>Generate monthly rent invoices, record collections and track outstanding balances.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>Refresh</button></div>
    {error&&<div className="module-alert" role="alert">{error}</div>}{success&&<div className="module-success" role="status">{success}</div>}
    <div className="rooms-stats-grid rent-stats"><div className="rooms-stat-card"><span>Total invoiced</span><strong>{money(totals.billed)}</strong><small>All generated rent invoices</small></div><div className="rooms-stat-card"><span>Rent collected</span><strong>{money(totals.collected)}</strong><small>Confirmed rent payments</small></div><div className="rooms-stat-card"><span>Outstanding</span><strong>{money(totals.outstanding)}</strong><small>Unpaid invoice balances</small></div><div className="rooms-stat-card"><span>Invoices</span><strong>{invoices.length}</strong><small>Across all billing months</small></div></div>
    <div className="rent-generate-panel"><div><h2><CalendarDays size={17}/> Generate monthly rent</h2><p>Creates one invoice per active resident allocation for the selected month. Running it again will not create duplicates.</p></div><div className="rent-generate-controls"><label>Billing month<input type="month" value={month.slice(0,7)} onChange={e=>setMonth(e.target.value+"-01")}/></label><button className="primary-button" onClick={()=>void generate()} disabled={saving||!propertyId}><Plus size={15}/>Generate invoices</button></div></div>
    {selectedInvoice&&<form className="module-form-card rent-payment-form" onSubmit={recordPayment}><div className="module-form-heading"><div><h2>Record rent payment</h2><p>{residentMap.get(selectedInvoice.resident_id)?.full_name||"Resident"} · {selectedInvoice.invoice_number}</p></div><button type="button" className="secondary-button" onClick={()=>setSelectedInvoice(null)}>Close</button></div><div className="module-form-grid"><label>Amount received (₹) *<input required type="number" min="0.01" max={Number(selectedInvoice.total_amount)-(paidByInvoice.get(selectedInvoice.id)||0)} step="0.01" value={form.amount} onChange={e=>setForm(v=>({...v,amount:e.target.value}))}/><small>Outstanding: {money(Number(selectedInvoice.total_amount)-(paidByInvoice.get(selectedInvoice.id)||0))}</small></label><label>Payment method *<select value={form.method} onChange={e=>setForm(v=>({...v,method:e.target.value}))}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></label><label>Transaction reference<input value={form.reference} onChange={e=>setForm(v=>({...v,reference:e.target.value}))}/></label><label>Payment date *<input required type="date" value={form.date} onChange={e=>setForm(v=>({...v,date:e.target.value}))}/></label><label className="rent-notes-field">Notes<textarea value={form.notes} onChange={e=>setForm(v=>({...v,notes:e.target.value}))}/></label></div><div className="module-form-actions"><button className="primary-button" disabled={saving}><Wallet size={15}/>{saving?"Saving…":"Save payment & generate receipt"}</button></div></form>}
    <div className="residents-list-panel rent-invoices-panel"><div className="residents-list-toolbar"><div><h2>Rent invoices</h2><p>{filtered.length} of {invoices.length} invoices</p></div><label className="rent-filter-label">Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="pending">Pending</option><option value="partial">Partially paid</option><option value="paid">Paid</option><option value="overdue">Overdue</option></select></label></div>{loading?<div className="module-loading">Loading rent records…</div>:filtered.length===0?<div className="module-empty"><ReceiptIndianRupee size={25}/><h2>No rent invoices yet</h2><p>Choose a billing month and generate invoices for residents with active bed allocations.</p></div>:<div className="residents-table-wrap"><table className="residents-table rent-table"><thead><tr><th>Resident</th><th>Invoice / month</th><th>Due date</th><th>Rent</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead><tbody>{filtered.map(i=>{const resident=residentMap.get(i.resident_id);const paid=paidByInvoice.get(i.id)||0;const balance=Math.max(0,Number(i.total_amount)-paid);const status=balance===0?"paid":paid>0?"partially_paid":i.due_date<new Date().toISOString().slice(0,10)?"overdue":"pending";return <tr key={i.id}><td><strong>{resident?.full_name||"Resident"}</strong><small>{resident?.phone||"—"}</small></td><td>{i.invoice_number}<small>{new Date(i.billing_month+"T00:00:00").toLocaleDateString("en-IN",{month:"short",year:"numeric"})}</small></td><td>{new Date(i.due_date+"T00:00:00").toLocaleDateString("en-IN")}</td><td>{money(Number(i.total_amount))}</td><td>{money(paid)}</td><td><strong>{money(balance)}</strong></td><td><span className={"status-chip "+(status==="paid"?"status-active":"status-planned")}>{status.replace("_"," ")}</span></td><td>{balance>0&&<button className="secondary-button" onClick={()=>openPayment(i)}>Record payment</button>}</td></tr>})}</tbody></table></div>}</div>
    <div className="residents-list-panel rent-payments-panel"><div className="residents-list-toolbar"><div><h2>Payment history</h2><p>{payments.filter(p=>p.status==="confirmed").length} confirmed payments</p></div></div>{payments.length===0?<div className="module-empty"><Wallet size={24}/><h2>No payments recorded</h2><p>Payments and printable receipts will appear here.</p></div>:<div className="residents-table-wrap"><table className="residents-table"><thead><tr><th>Receipt</th><th>Resident</th><th>Date</th><th>Method</th><th>Amount</th><th>Receipt</th></tr></thead><tbody>{payments.filter(p=>p.status==="confirmed").map(p=><tr key={p.id}><td><strong>{p.receipt_number}</strong></td><td>{residentMap.get(p.resident_id)?.full_name||"Resident"}</td><td>{new Date(p.payment_date).toLocaleDateString("en-IN")}</td><td>{p.payment_method.replace("_"," ")}</td><td><strong>{money(Number(p.amount))}</strong></td><td><button className="secondary-button" onClick={()=>printReceipt(p)}><Download size={13}/>Print</button></td></tr>)}</tbody></table></div>}</div>
    <p className="module-footnote">Rent invoices and payments are tenant-scoped. Security deposits are excluded from monthly rent invoices and collections; they remain one-time move-in amounts with separate deposit transactions.</p>
  </section>;
}
