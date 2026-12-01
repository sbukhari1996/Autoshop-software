import { useEscapeKey } from "./useEscapeKey";
import React from "react";
import { LineItemPresetPicker } from "./LineItemPresetPicker";
import type { CollisionPresetItem } from "./collisionLineItemPresets";
import { InvoicePreview, type InvoicePreviewData } from "./InvoicePreview";

type Customer = { id: string; firstName: string; lastName: string; phone: string | null; email?: string | null; address?: string | null };
type Job = { id: string; jobNumber: string; claimId?: string | null; customer: Customer };
type Claim = { id: string; claimNumber: string | null; customer: Customer };
type LineItem = { id?: string; description: string; quantity: number | string; unitPrice: number | string };
type Payment = { id: string; method: string; amount: number; date: string; notes: string | null };
type InvoiceDocument = { id: string; fileName: string; documentType: string; description: string | null; createdAt: string };
export type Invoice = { id: string; invoiceNumber: string; customerId?: string | null; customer: Customer | null; jobId?: string | null; job?: { id: string; jobNumber: string } | null; claimId?: string | null; claim?: { id: string; claimNumber: string | null } | null; walkInCustomerName?: string | null; walkInCustomerAddress?: string | null; walkInCustomerPhone?: string | null; walkInCustomerEmail?: string | null; walkInVehicleYear?: number | null; walkInVehicleMake?: string | null; walkInVehicleModel?: string | null; walkInVehicleTrim?: string | null; walkInVehicleVin?: string | null; walkInVehicleLicense?: string | null; walkInVehicleState?: string | null; status: string; issueDate: string; dueDate: string | null; subtotal: number; discountType?: string | null; discountValue?: number; discountAmount?: number; tax: number; total: number; amountPaid: number; balanceDue: number; lineItems: LineItem[]; payments: Payment[]; documents?: InvoiceDocument[]; notes: string | null };
type Request = <T>(path: string, options?: RequestInit) => Promise<T>;
type FormLine = { description: string; quantity: string; unitPrice: string };
type PdfResult = { downloadUrl: string; fileName: string };
const methods = [["cash", "Cash"], ["debit_card", "Debit card"], ["credit_card", "Credit card"], ["check", "Check"], ["ach", "ACH"], ["other", "Other"]];
const humanize = (value: string) => value.replace(/_/g, " ");
const today = () => new Date().toISOString().slice(0, 10);
const money = (value: number) => `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "No due date";
const freshLine = (): FormLine => ({ description: "", quantity: "1", unitPrice: "" });
let activeInvoicePdfDownload: (() => void) | null = null;
let activeInvoiceDelete: (() => void) | null = null;

export function InvoiceView({ invoices, customers, jobs, claims, request, apiUrl, onChanged, focus, onFocusHandled }: { invoices: Invoice[]; customers: Customer[]; jobs: Job[]; claims: Claim[]; request: Request; apiUrl: string; onChanged: () => Promise<void>; focus?: { kind: string; id: string; nonce: number } | null; onFocusHandled?: () => void }) {
  const [selected, setSelected] = React.useState<Invoice | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [paymentInvoice, setPaymentInvoice] = React.useState<Invoice | null>(null);
  React.useEffect(() => {
    if (focus?.kind !== "invoice") return;
    const match = invoices.find((invoice) => invoice.id === focus.id);
    if (!match) return;
    setCreating(false);
    setSelected(match);
    onFocusHandled?.();
  }, [focus, invoices]);
  const [query, setQuery] = React.useState("");
  const filtered = invoices.filter((invoice) => `${invoice.invoiceNumber} ${invoice.customer ? `${invoice.customer.firstName} ${invoice.customer.lastName}` : invoice.walkInCustomerName || "walk-in counter sale"} ${invoice.job?.jobNumber || ""}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="invoice-workspace">
    <section className="invoice-toolbar"><div><p className="eyebrow">Receivables control</p><h2>Invoice register</h2><p className="subheading">Create repair invoices, record collections, and keep balances current.</p></div><div className="invoice-actions"><input aria-label="Search invoices" placeholder="Search invoice, customer, or RO" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="secondary-button" onClick={() => void onChanged()}>Refresh</button><button className="orange-button" onClick={() => setCreating(true)}>New invoice</button></div></section>
    <section className="metric-grid invoice-metrics"><Metric label="Open balance" value={money(invoices.reduce((sum, item) => sum + item.balanceDue, 0))} note="Across all invoices" tone="orange" /><Metric label="Collected" value={money(invoices.reduce((sum, item) => sum + item.amountPaid, 0))} note="Payments recorded" tone="green" /><Metric label="Invoices" value={String(invoices.length)} note="All statuses" tone="blue" /><Metric label="Needs follow-up" value={String(invoices.filter((item) => item.status === "overdue" || item.status === "partial").length)} note="Partial or overdue" tone="purple" /></section>
    <section className="surface"><div className="surface-heading"><div><h2>Invoices</h2><p>Every invoice and its current collection status</p></div></div>{filtered.length ? <div className="finance-table-wrap"><table className="data-table invoice-table"><thead><tr><th>Invoice</th><th>Customer</th><th>Repair order</th><th>Issued</th><th>Total</th><th>Balance</th><th>Status</th></tr></thead><tbody>{filtered.map((invoice) => <tr className="clickable-row" key={invoice.id} onClick={() => setSelected(invoice)}><td data-label="Invoice"><strong className="mono">{invoice.invoiceNumber}</strong><small className="table-subtext">Due {date(invoice.dueDate)}</small></td><td data-label="Customer">{invoice.customer ? `${invoice.customer.firstName} ${invoice.customer.lastName}` : invoice.walkInCustomerName || "Walk-in / counter sale"}</td><td data-label="Repair order">{invoice.job?.jobNumber || "Unlinked"}<small className="table-subtext">{invoice.claim?.claimNumber ? `Claim ${invoice.claim.claimNumber}` : "No claim linked"}</small></td><td data-label="Issued">{date(invoice.issueDate)}</td><td data-label="Total"><strong>{money(invoice.total)}</strong></td><td data-label="Balance" className={invoice.balanceDue > 0 ? "finance-expense" : "finance-income"}>{money(invoice.balanceDue)}</td><td data-label="Status"><span className={`status-pill ${invoice.status === "paid" ? "green" : invoice.status === "partial" || invoice.status === "overdue" ? "orange" : "blue"}`}>{humanize(invoice.status)}</span></td></tr>)}</tbody></table></div> : <EmptyInvoice text={query ? "No invoices match this search." : "No invoices yet. Create one with or without an existing customer."} action={!query ? () => setCreating(true) : undefined} />}</section>
    {(creating || selected || paymentInvoice) && <InvoiceModal invoice={paymentInvoice || selected} mode={creating ? "create" : paymentInvoice ? "payment" : "detail"} customers={customers} jobs={jobs} claims={claims} request={request} apiUrl={apiUrl} onClose={() => { setCreating(false); setSelected(null); setPaymentInvoice(null); }} onSaved={async () => { setCreating(false); setSelected(null); setPaymentInvoice(null); await onChanged(); }} onPayment={() => { if (selected) { setPaymentInvoice(selected); setSelected(null); } }} />}
  </div>;
}

function InvoiceModal({ invoice, mode, customers, jobs, claims, request, apiUrl, onClose, onSaved, onPayment }: { invoice: Invoice | null; mode: "create" | "detail" | "payment"; customers: Customer[]; jobs: Job[]; claims: Claim[]; request: Request; apiUrl: string; onClose: () => void; onSaved: () => Promise<void>; onPayment: () => void }) {
  useEscapeKey(onClose);
  const [editingExisting, setEditingExisting] = React.useState(false);
  const [customerId, setCustomerId] = React.useState(invoice?.customerId || invoice?.customer?.id || "");
  const [jobId, setJobId] = React.useState(invoice?.jobId || "");
  const [claimId, setClaimId] = React.useState(invoice?.claimId || "");
  const [walkInCustomerName, setWalkInCustomerName] = React.useState(invoice?.walkInCustomerName || "");
  const [walkInCustomerAddress, setWalkInCustomerAddress] = React.useState(invoice?.walkInCustomerAddress || "");
  const [walkInCustomerPhone, setWalkInCustomerPhone] = React.useState(invoice?.walkInCustomerPhone || "");
  const [walkInCustomerEmail, setWalkInCustomerEmail] = React.useState(invoice?.walkInCustomerEmail || "");
  const [walkInVehicleYear, setWalkInVehicleYear] = React.useState(invoice?.walkInVehicleYear ? String(invoice.walkInVehicleYear) : "");
  const [walkInVehicleMake, setWalkInVehicleMake] = React.useState(invoice?.walkInVehicleMake || "");
  const [walkInVehicleModel, setWalkInVehicleModel] = React.useState(invoice?.walkInVehicleModel || "");
  const [walkInVehicleTrim, setWalkInVehicleTrim] = React.useState(invoice?.walkInVehicleTrim || "");
  const [walkInVehicleVin, setWalkInVehicleVin] = React.useState(invoice?.walkInVehicleVin || "");
  const [walkInVehicleLicense, setWalkInVehicleLicense] = React.useState(invoice?.walkInVehicleLicense || "");
  const [walkInVehicleState, setWalkInVehicleState] = React.useState(invoice?.walkInVehicleState || "");
  const [vinLoading, setVinLoading] = React.useState(false);
  const [vinMessage, setVinMessage] = React.useState("");
  const [number, setNumber] = React.useState(invoice?.invoiceNumber || "");
  const [issueDate, setIssueDate] = React.useState(invoice?.issueDate?.slice(0, 10) || today());
  const [dueDate, setDueDate] = React.useState(invoice?.dueDate?.slice(0, 10) || today());
  const [discountType, setDiscountType] = React.useState<"amount" | "percent">(invoice?.discountType === "percent" ? "percent" : "amount");
  const [discountValue, setDiscountValue] = React.useState(String(invoice?.discountValue ?? 0));
  const [taxRate, setTaxRate] = React.useState(invoice ? String(Number((invoice.tax * 100 / Math.max(invoice.subtotal - (invoice.discountAmount ?? 0), 0.01)).toFixed(3))) : "8.875");
  const [lines, setLines] = React.useState<FormLine[]>(invoice?.lineItems.map((line) => ({ description: line.description, quantity: String(line.quantity), unitPrice: String(line.unitPrice) })) || [freshLine()]);
  const [payment, setPayment] = React.useState({ method: "cash", amount: "", date: today(), notes: "" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [presetsOpen, setPresetsOpen] = React.useState(false);
  async function decodeWalkInVin() {
    const vin = walkInVehicleVin.trim();
    if (!vin) { setVinMessage("Enter a VIN first."); return; }
    setVinLoading(true);
    setVinMessage("");
    try {
      const result = await request<{ year: string; make: string; model: string; trim: string }>(`/vin/${encodeURIComponent(vin)}`);
      setWalkInVehicleVin(vin.toUpperCase());
      setWalkInVehicleYear(result.year);
      setWalkInVehicleMake(result.make);
      setWalkInVehicleModel(result.model);
      setWalkInVehicleTrim(result.trim);
      setVinMessage(`Decoded ${[result.year, result.make, result.model, result.trim].filter(Boolean).join(" ")}`);
    } catch (decodeError) {
      setVinMessage(decodeError instanceof Error ? decodeError.message : "VIN could not be decoded");
    } finally {
      setVinLoading(false);
    }
  }
  async function downloadPdf() {
    if (!invoice) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<PdfResult>(`/invoices/${invoice.id}/pdf`, { method: "POST" });
      const response = await fetch(new URL(result.downloadUrl, apiUrl).toString(), { headers: { Authorization: `Bearer ${localStorage.getItem("repairos_token") || ""}` } });
      if (!response.ok) throw new Error("Unable to download invoice PDF");
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = result.fileName;
      link.click();
      URL.revokeObjectURL(blobUrl);
    } catch (pdfError) { setError(pdfError instanceof Error ? pdfError.message : "Unable to download invoice PDF"); } finally { setBusy(false); }
  }
  React.useEffect(() => { activeInvoicePdfDownload = () => void downloadPdf(); activeInvoiceDelete = () => void deleteInvoice(); return () => { activeInvoicePdfDownload = null; activeInvoiceDelete = null; }; }, [invoice?.id]);
  const availableJobs = jobs.filter((job) => job.customer.id === customerId);
  const availableClaims = claims.filter((claim) => claim.customer.id === customerId);
  const subtotal = lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitPrice || 0), 0);
  const discountAmount = Math.min(subtotal, discountType === "percent" ? subtotal * Number(discountValue || 0) / 100 : Number(discountValue || 0));
  const tax = (subtotal - discountAmount) * Number(taxRate || 0) / 100;
  const total = subtotal - discountAmount + tax;
  async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); setError(""); try { await request(mode === "create" ? "/invoices" : `/invoices/${invoice?.id}`, { method: mode === "create" ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: customerId || null, jobId: jobId || null, claimId: claimId || null, walkInCustomerName: customerId ? null : walkInCustomerName, walkInCustomerAddress: customerId ? null : walkInCustomerAddress, walkInCustomerPhone: customerId ? null : walkInCustomerPhone, walkInCustomerEmail: customerId ? null : walkInCustomerEmail, walkInVehicleYear: walkInVehicleYear ? Number(walkInVehicleYear) : null, walkInVehicleMake, walkInVehicleModel, walkInVehicleTrim, walkInVehicleVin, walkInVehicleLicense, walkInVehicleState, invoiceNumber: number || undefined, issueDate, dueDate: dueDate || undefined, taxRate: Number(taxRate || 0), discountType: discountAmount > 0 ? discountType : null, discountValue: Number(discountValue || 0), lineItems: lines.map((line) => ({ description: line.description, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice) })) }) }); await onSaved(); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Unable to save invoice"); } finally { setBusy(false); } }
  async function recordPayment(event: React.FormEvent) { event.preventDefault(); if (!invoice) return; setBusy(true); setError(""); try { await request(`/invoices/${invoice.id}/payments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payment, amount: Number(payment.amount) }) }); await onSaved(); } catch (paymentError) { setError(paymentError instanceof Error ? paymentError.message : "Unable to record payment"); } finally { setBusy(false); } }
  async function deleteInvoice() { if (!invoice || !window.confirm(`Delete invoice ${invoice.invoiceNumber}? This cannot be undone.`)) return; setBusy(true); setError(""); try { await request(`/invoices/${invoice.id}`, { method: "DELETE" }); await onSaved(); } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Unable to delete invoice"); } finally { setBusy(false); } }
  function updateLine(index: number, key: keyof FormLine, value: string) { setLines(lines.map((line, lineIndex) => lineIndex === index ? { ...line, [key]: value } : line)); }
  function addPresetLines(items: CollisionPresetItem[]) {
    const presetLines: FormLine[] = items.map((item) => ({ description: item.description, quantity: "1", unitPrice: item.unitPrice ? String(item.unitPrice) : "" }));
    const onlyBlankLine = lines.length === 1 && !lines[0].description && !lines[0].unitPrice;
    setLines(onlyBlankLine ? presetLines : [...lines, ...presetLines]);
  }
  const selectedCustomer = customers.find((customer) => customer.id === customerId) || null;
  const previewData: InvoicePreviewData = {
    invoiceNumber: number,
    issueDate,
    dueDate,
    billTo: selectedCustomer
      ? { name: `${selectedCustomer.firstName} ${selectedCustomer.lastName}`, address: selectedCustomer.address, phone: selectedCustomer.phone, email: selectedCustomer.email }
      : { name: walkInCustomerName, address: walkInCustomerAddress, phone: walkInCustomerPhone, email: walkInCustomerEmail },
    vehicle: [walkInVehicleYear, walkInVehicleMake, walkInVehicleModel, walkInVehicleTrim].filter(Boolean).join(" "),
    vin: walkInVehicleVin,
    plate: [walkInVehicleLicense, walkInVehicleState].filter(Boolean).join(" "),
    lines: lines.map((line) => ({ description: line.description, quantity: Number(line.quantity || 0), unitPrice: Number(line.unitPrice || 0) })),
    taxRate: Number(taxRate || 0),
    subtotal,
    discount: discountAmount,
    tax,
    total,
    amountPaid: invoice ? invoice.amountPaid : undefined,
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal invoice-modal"
        onSubmit={mode === "payment" ? recordPayment : mode === "detail" && !editingExisting ? (event) => event.preventDefault() : save}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-heading invoice-modal-heading">
          <div><p className="eyebrow">{mode === "create" ? "New invoice" : "Invoice record"}</p><h2>{mode === "create" ? "Create invoice" : invoice?.invoiceNumber || "Invoice"}</h2></div>
          <div className="invoice-modal-heading-actions">
            {mode === "detail" && editingExisting && <button className="orange-button invoice-edit-save" type="submit" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>}
            <button type="button" className="close-button" onClick={onClose} aria-label="Close"><span aria-hidden="true">×</span></button>
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <div className={`invoice-split${mode === "payment" ? " is-single" : ""}`}>
          <div className="invoice-form-pane">
            {mode === "detail" && invoice && !editingExisting ? (
              <InvoiceDetail invoice={invoice} onEdit={() => setEditingExisting(true)} onPayment={onPayment} request={request} apiUrl={apiUrl} />
            ) : mode === "payment" && invoice ? (
              <PaymentForm payment={payment} setPayment={setPayment} balance={invoice.balanceDue} />
            ) : (
              <>
                {!jobId && <>
                  <div className="records-section-heading"><h4>Vehicle details (optional)</h4></div>
                  <div className="vin-control-row">
                    <label>VIN<input value={walkInVehicleVin} onChange={(event) => setWalkInVehicleVin(event.target.value.toUpperCase())} autoComplete="off" /></label>
                    <button type="button" className="secondary-button" onClick={() => void decodeWalkInVin()} disabled={vinLoading}>{vinLoading ? "Decoding..." : "Decode VIN"}</button>
                  </div>
                  {vinMessage && <p className={vinMessage.startsWith("Decoded") ? "vin-success" : "vin-error"}>{vinMessage}</p>}
                  <div className="invoice-form-grid">
                    <label>Year<input type="number" min="1886" step="1" value={walkInVehicleYear} onChange={(event) => setWalkInVehicleYear(event.target.value)} /></label>
                    <label>Make<input value={walkInVehicleMake} onChange={(event) => setWalkInVehicleMake(event.target.value)} /></label>
                    <label>Model<input value={walkInVehicleModel} onChange={(event) => setWalkInVehicleModel(event.target.value)} /></label>
                    <label>Trim<input value={walkInVehicleTrim} onChange={(event) => setWalkInVehicleTrim(event.target.value)} /></label>
                    <label>License plate<input value={walkInVehicleLicense} onChange={(event) => setWalkInVehicleLicense(event.target.value.toUpperCase())} /></label>
                    <label>Plate state<input value={walkInVehicleState} onChange={(event) => setWalkInVehicleState(event.target.value.toUpperCase())} /></label>
                  </div>
                </>}
                <div className="invoice-form-grid">
                  <label>Existing customer (optional)
                    <select value={customerId} onChange={(event) => { setCustomerId(event.target.value); setJobId(""); setClaimId(""); }}>
                      <option value="">No customer (walk-in / parts sale)</option>
                      {customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.firstName} {customer.lastName}{customer.phone ? ` · ${customer.phone}` : ""}</option>)}
                    </select>
                  </label>
                  <label>Invoice number<input value={number} onChange={(event) => setNumber(event.target.value)} placeholder="Auto-generated if blank" /></label>
                  <label>Issue date<input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
                  <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
                  <label>Linked job
                    <select value={jobId} onChange={(event) => { setJobId(event.target.value); const job = availableJobs.find((item) => item.id === event.target.value); if (job?.claimId) setClaimId(job.claimId); }} disabled={!customerId}>
                      <option value="">No linked job</option>
                      {availableJobs.map((job) => <option value={job.id} key={job.id}>{job.jobNumber}</option>)}
                    </select>
                  </label>
                  <label>Linked claim
                    <select value={claimId} onChange={(event) => setClaimId(event.target.value)} disabled={!customerId}>
                      <option value="">No linked claim</option>
                      {availableClaims.map((claim) => <option value={claim.id} key={claim.id}>{claim.claimNumber || "Unnumbered claim"}</option>)}
                    </select>
                  </label>
                  <label>Tax rate (%)<input min="0" step="0.001" type="number" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} /></label><label>Discount<select value={discountType} onChange={(event) => setDiscountType(event.target.value as "amount" | "percent")}><option value="amount">$ amount</option><option value="percent">% of subtotal</option></select></label><label>Discount value<input min="0" step="0.01" type="number" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} /></label>
                </div>
                {!customerId && <>
                  <div className="records-section-heading"><h4>Walk-in customer details</h4></div>
                  <div className="invoice-form-grid">
                    <label>Customer name<input value={walkInCustomerName} onChange={(event) => setWalkInCustomerName(event.target.value)} autoComplete="name" /></label>
                    <label>Phone<input type="tel" value={walkInCustomerPhone} onChange={(event) => setWalkInCustomerPhone(event.target.value)} autoComplete="tel" /></label>
                    <label>Email<input type="email" value={walkInCustomerEmail} onChange={(event) => setWalkInCustomerEmail(event.target.value)} autoComplete="email" /></label>
                    <label>Address<input value={walkInCustomerAddress} onChange={(event) => setWalkInCustomerAddress(event.target.value)} autoComplete="street-address" /></label>
                  </div>
                </>}
                <div className="invoice-lines">
                  <div className="records-section-heading">
                    <h4>Line items</h4>
                    <div className="estimate-actions">
                      <button type="button" className="text-button" onClick={() => setPresetsOpen(true)}>Select from library</button>
                      <button type="button" className="text-button" onClick={() => setLines([...lines, freshLine()])}>+ Add line</button>
                    </div>
                  </div>
                  <LineItemPresetPicker open={presetsOpen} onClose={() => setPresetsOpen(false)} onAdd={addPresetLines} />
                  <div className="invoice-line-head" aria-hidden="true"><span>Description</span><span>Qty</span><span>Unit price</span><span>Amount</span><span /></div>
                  <div className="invoice-line-list">
                    {lines.map((line, index) => <div className="invoice-line" key={index}>
                      <input required placeholder="Description" aria-label={`Line ${index + 1} description`} value={line.description} onChange={(event) => updateLine(index, "description", event.target.value)} />
                      <input required min="0.01" step="0.01" type="number" placeholder="Qty" aria-label={`Line ${index + 1} quantity`} value={line.quantity} onChange={(event) => updateLine(index, "quantity", event.target.value)} />
                      <input required min="0" step="0.01" type="number" placeholder="Unit price" aria-label={`Line ${index + 1} unit price`} value={line.unitPrice} onChange={(event) => updateLine(index, "unitPrice", event.target.value)} />
                      <strong>{money(Number(line.quantity || 0) * Number(line.unitPrice || 0))}</strong>
                      {lines.length > 1 ? <button type="button" className="remove-line" aria-label={`Remove line ${index + 1}`} onClick={() => setLines(lines.filter((_, lineIndex) => lineIndex !== index))}>×</button> : <span />}
                    </div>)}
                  </div>
                  <div className="invoice-totals">
                    <span>Subtotal <b>{money(subtotal)}</b></span>
                    {discountAmount > 0 && <span>Discount <b>-{money(discountAmount)}</b></span>}<span>Sales tax <b>{money(tax)}</b></span>
                    <strong><span>Total cost of repairs</span><b>{money(total)}</b></strong>
                  </div>
                </div>
              </>
            )}
            {mode === "detail" && !editingExisting && invoice && <p className="bookkeeping-note">Payments recorded here automatically populate Bookkeeping as income.</p>}
            <div className="invoice-footer">
              {mode === "create" && <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>}
              {!(mode === "detail" && editingExisting) && <button
                type={mode === "detail" && !editingExisting ? "button" : "submit"}
                className="orange-button"
                onClick={mode === "detail" && !editingExisting ? onClose : undefined}
                disabled={busy}
              >
                {busy ? "Saving..." : mode === "payment" ? "Record payment" : mode === "create" ? "Save invoice" : mode === "detail" ? "Close" : "Save changes"}
              </button>}
            </div>
          </div>
          {mode !== "payment" && <aside className="invoice-preview-pane">
            <div className="invoice-preview-toolbar">
              <div><span>Live preview</span><small>Updates as you type. This is how the printed invoice will look.</small></div>
              <button type="button" className="secondary-button" onClick={() => window.print()}>Print preview</button>
            </div>
            <InvoicePreview data={previewData} />
          </aside>}
        </div>
      </form>
    </div>
  );
}

function InvoiceDetail({ invoice, onEdit, onPayment, request, apiUrl }: { invoice: Invoice; onEdit: () => void; onPayment: () => void; request: Request; apiUrl: string }) {
  const customerName = invoice.customer ? `${invoice.customer.firstName} ${invoice.customer.lastName}` : invoice.walkInCustomerName || "Walk-in / counter sale";
  const customerAddress = invoice.customer?.address || invoice.walkInCustomerAddress;
  const customerPhone = invoice.customer?.phone || invoice.walkInCustomerPhone;
  const customerEmail = invoice.customer?.email || invoice.walkInCustomerEmail;
  const vehicle = [invoice.walkInVehicleYear, invoice.walkInVehicleMake, invoice.walkInVehicleModel, invoice.walkInVehicleTrim].filter(Boolean).join(" ");
  return <>
    <div className="invoice-detail-grid">
      <div><span>Customer</span><strong>{customerName}</strong></div>
      <div><span>Status</span><strong className={`status-pill ${invoice.status === "paid" ? "green" : "orange"}`}>{humanize(invoice.status)}</strong></div>
      <div><span>Issue date</span><strong>{date(invoice.issueDate)}</strong></div>
      <div><span>Due date</span><strong>{date(invoice.dueDate)}</strong></div>
      <div><span>Total</span><strong>{money(invoice.total)}</strong></div>
      <div><span>Balance</span><strong className={invoice.balanceDue ? "finance-expense" : "finance-income"}>{money(invoice.balanceDue)}</strong></div>
    </div>
    {(customerAddress || customerPhone || customerEmail || vehicle || invoice.walkInVehicleVin || invoice.walkInVehicleLicense) && <p className="bookkeeping-note">
      {[customerAddress, customerPhone, customerEmail, vehicle, invoice.walkInVehicleVin && `VIN ${invoice.walkInVehicleVin}`, invoice.walkInVehicleLicense && `Plate ${invoice.walkInVehicleLicense}${invoice.walkInVehicleState ? ` (${invoice.walkInVehicleState})` : ""}`].filter(Boolean).join(" · ")}
    </p>}
    <div className="records-section"><div className="records-section-heading"><h4>Invoice actions</h4><div className="invoice-actions"><button type="button" className="secondary-button" onClick={onEdit}>Edit invoice</button><button type="button" className="secondary-button" onClick={() => activeInvoicePdfDownload?.()}>Print / download PDF</button><button type="button" className="orange-button" onClick={onPayment}>Record payment</button><button type="button" className="danger-button" onClick={() => activeInvoiceDelete?.()}>Delete invoice</button></div></div><h4>Payments</h4>{invoice.payments.length ? invoice.payments.map((payment) => <div className="record-summary" key={payment.id}><strong>{money(payment.amount)} · {payment.method.replace("_", " ")}</strong><small>{date(payment.date)}{payment.notes ? ` · ${payment.notes}` : ""}</small></div>) : <p className="records-muted">No payments recorded yet.</p>}</div>
    <InvoiceReceipts invoiceId={invoice.id} initialDocuments={invoice.documents || []} request={request} apiUrl={apiUrl} />
  </>;
}

function InvoiceReceipts({ invoiceId, initialDocuments, request, apiUrl }: { invoiceId: string; initialDocuments: InvoiceDocument[]; request: Request; apiUrl: string }) {
  const [documents, setDocuments] = React.useState<InvoiceDocument[]>(initialDocuments);
  const [file, setFile] = React.useState<File | null>(null);
  const [description, setDescription] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [preview, setPreview] = React.useState<{ url: string; type: string; fileName: string } | null>(null);
  const previewUrl = React.useRef<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { setDocuments(initialDocuments); }, [invoiceId]);
  React.useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);
  async function uploadReceipt() {
    if (!file) { setError("Choose a receipt file first."); return; }
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("documentType", "receipt");
      if (description) body.append("description", description);
      const result = await request<{ documents: InvoiceDocument[] }>(`/invoices/${invoiceId}/documents`, { method: "POST", body });
      setDocuments([...result.documents, ...documents]);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setDescription("");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to attach receipt");
    } finally {
      setUploading(false);
    }
  }
  async function previewReceipt(receipt: InvoiceDocument) {
    setError("");
    try {
      const response = await fetch(new URL(`invoices/${invoiceId}/documents/${receipt.id}/download`, `${apiUrl.replace(/\/$/, "")}/`).toString(), { headers: { Authorization: `Bearer ${localStorage.getItem("repairos_token") || ""}` } });
      if (!response.ok) throw new Error("Unable to open receipt");
      const blob = await response.blob();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      const url = URL.createObjectURL(blob);
      previewUrl.current = url;
      setPreview({ url, type: blob.type, fileName: receipt.fileName });
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "Unable to open receipt");
    }
  }
  async function downloadReceipt(receipt: InvoiceDocument) {
    try {
      const response = await fetch(new URL(`invoices/${invoiceId}/documents/${receipt.id}/download`, `${apiUrl.replace(/\/$/, "")}/`).toString(), { headers: { Authorization: `Bearer ${localStorage.getItem("repairos_token") || ""}` } });
      if (!response.ok) throw new Error("Unable to download receipt");
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = window.document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = receipt.fileName;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Unable to download receipt");
    }
  }
  async function deleteReceipt(documentId: string) {
    if (!window.confirm("Remove this receipt? This cannot be undone.")) return;
    setError("");
    try {
      await request(`/invoices/${invoiceId}/documents/${documentId}`, { method: "DELETE" });
      setDocuments(documents.filter((item) => item.id !== documentId));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to remove receipt");
    }
  }
  return <div className="records-section">
    <div className="records-section-heading"><h4>Receipts</h4></div>
    {error && <div className="error-banner">{error}</div>}
    <div className="receipt-upload-form">
      <input ref={fileInput} type="file" accept="image/*,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} />
      <input placeholder="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} />
      <button type="button" className="orange-button" onClick={() => void uploadReceipt()} disabled={uploading}>{uploading ? "Attaching..." : "Attach receipt"}</button>
    </div>
    {documents.length ? documents.map((receipt) => <div className="record-summary" key={receipt.id}><strong>{receipt.fileName}</strong><small>{receipt.description ? `${receipt.description} · ` : ""}{new Date(receipt.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</small><div className="invoice-actions"><button type="button" className="secondary-button" onClick={() => void previewReceipt(receipt)}>View</button><button type="button" className="secondary-button" onClick={() => void downloadReceipt(receipt)}>Download</button><button type="button" className="danger-button" onClick={() => void deleteReceipt(receipt.id)}>Remove</button></div></div>) : <p className="records-muted">No receipts attached yet.</p>}
    {preview && <div className="invoice-receipt-preview">
      <div className="records-section-heading"><h4>{preview.fileName}</h4><button type="button" className="text-button" onClick={() => { URL.revokeObjectURL(preview.url); previewUrl.current = null; setPreview(null); }}>Close preview</button></div>
      {preview.type === "application/pdf" || /\.pdf$/i.test(preview.fileName)
        ? <iframe className="invoice-receipt-preview-pdf" src={preview.url} title={`Receipt preview: ${preview.fileName}`} />
        : preview.type.startsWith("image/")
          ? <img className="invoice-receipt-preview-image" src={preview.url} alt={`Receipt preview: ${preview.fileName}`} />
          : <p className="records-muted">Preview is not available for this file type. Download the file to open it.</p>}
    </div>}
  </div>;
}
function PaymentForm({ payment, setPayment, balance }: { payment: { method: string; amount: string; date: string; notes: string }; setPayment: React.Dispatch<React.SetStateAction<{ method: string; amount: string; date: string; notes: string }>>; balance: number }) { return <div className="invoice-form-grid"><label>Amount<input required max={balance} min="0.01" step="0.01" type="number" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} /></label><label>Method<select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })}>{methods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>Date<input required type="date" value={payment.date} onChange={(event) => setPayment({ ...payment, date: event.target.value })} /></label><label>Notes<input value={payment.notes} onChange={(event) => setPayment({ ...payment, notes: event.target.value })} placeholder="Optional note" /></label><p className="records-muted">Remaining balance: <strong>{money(balance)}</strong></p></div>; }
function Metric({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) { return <div className="metric-card"><div className={`metric-icon ${tone}`}><span>$</span></div><div className="metric-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div></div>; }
function EmptyInvoice({ text, action }: { text: string; action?: () => void }) { return <div className="empty-state">{text}{action && <button className="orange-button claim-empty-action" onClick={action}>Create invoice</button>}</div>; }