// ALPODEC PRO: deterministic, net-of-VAT calculation engine.
// Quantities: three decimal places; unit prices: four; money: two.
// Data access, permissions and persistence are intentionally outside this module.
function fixed(value, scale, label) {
  const s = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(s)) throw Error(label + ': expected a non-negative decimal');
  const [whole, fraction=''] = s.split('.');
  if (fraction.length > scale) throw Error(label + ': maximum ' + scale + ' decimals');
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(fraction.padEnd(scale,'0') || '0');
}
function sum(xs) { return xs.reduce((a,b)=>a+b,0n); }
function amount(qty,price) { return (qty * price + 50000n) / 100000n; }
function safe(n) { if (n > BigInt(Number.MAX_SAFE_INTEGER) || n < -BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Value outside safe range'); return Number(n); }
function key(x,label) { if (typeof x !== 'string' || !x.trim()) throw Error(label + ': missing id'); return x; }
function unique(rows,label) { const ids=new Set(); for(const r of rows){const id=key(r.id,label); if(ids.has(id)) throw Error(label+': duplicate id '+id); ids.add(id);} }
function validDate(value) {
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) throw Error('Invalid date');
}
export function calculateExecution({items=[],measurements=[],entries=[]}={}) {
  unique(items,'item'); unique(measurements,'measurement'); unique(entries,'financial entry');
  const catalog=items.map(x=>({id:x.id,qty:fixed(x.qty,3,'contract quantity'),price:fixed(x.price,4,'unit price')}));
  const index=new Map(catalog.map(x=>[x.id,x]));
  const totals=new Map(catalog.map(x=>[x.id,0n]));
  for(const row of measurements) {
    validDate(row.date);
    if(!index.has(row.itemId)) throw Error('Unknown measurement item');
    if(!['draft','approved','invoiced'].includes(row.status)) throw Error('Invalid measurement status');
    if(!['incremental','cumulative'].includes(row.mode)) throw Error('Invalid measurement mode');
    fixed(row.qty,3,'measurement quantity');
  }
  // Sorting requires a stable sequence for multiple approved records on the same day.
  const approved=measurements.filter(x=>x.status!=='draft').sort((a,b)=>a.date.localeCompare(b.date)||a.sequence-b.sequence);
  const positions=new Set();
  for(const row of approved){
    if(!Number.isSafeInteger(row.sequence)||row.sequence<0) throw Error('Invalid sequence');
    const k=JSON.stringify([row.itemId,row.date,row.sequence]);
    if(positions.has(k)) throw Error('Duplicate measurement position');
    positions.add(k);
    const previous=totals.get(row.itemId), qty=fixed(row.qty,3,'measurement quantity');
    if(row.mode==='cumulative'&&qty<previous) throw Error('Cumulative quantity cannot decrease; use a documented correction');
    totals.set(row.itemId,row.mode==='cumulative'?qty:previous+qty);
  }
  const lines=catalog.map(x=>{
    const executed=totals.get(x.id), within=executed>x.qty?x.qty:executed, excess=executed-within;
    return {id:x.id,contractCents:safe(amount(x.qty,x.price)),executedCents:safe(amount(within,x.price)),overrunCents:safe(amount(excess,x.price)),contractQuantity:safe(x.qty)/1000,executedQuantity:safe(executed)/1000,remainingQuantity:safe(x.qty-within)/1000,overrunQuantity:safe(excess)/1000};
  });
  const contract= sum(lines.map(x=>BigInt(x.contractCents)));
  const executed= sum(lines.map(x=>BigInt(x.executedCents)));
  const overrun= sum(lines.map(x=>BigInt(x.overrunCents)));
  const invoices=new Map(), allocation=new Map();
  let paid=0n, unallocated=0n;
  for(const entry of entries){
    if(!['invoice','payment'].includes(entry.type)) throw Error('Unknown financial entry type');
    const cents=fixed(entry.amount,2,'financial amount');
    if(entry.type==='invoice') invoices.set(entry.id,cents);
  }
  for(const entry of entries.filter(x=>x.type==='payment')){
    const cents=fixed(entry.amount,2,'payment amount'); paid+=cents;
    if(entry.invoiceId==null) { unallocated+=cents; continue; }
    if(!invoices.has(entry.invoiceId)) throw Error('Unknown invoice allocation');
    const next=(allocation.get(entry.invoiceId)||0n)+cents;
    if(next>invoices.get(entry.invoiceId)) throw Error('Payment allocation exceeds invoice; record the remaining amount separately');
    allocation.set(entry.invoiceId,next);
  }
  const invoiced=sum([...invoices.values()]);
  const allocated=sum([...allocation.values()]);
  return {lines,contractCents:safe(contract),approvedExecutedCents:safe(executed),unapprovedOverrunCents:safe(overrun),remainingExecutionCents:safe(contract-executed),progressPercent:contract?Number(executed*10000n/contract)/100:0,invoicedCents:safe(invoiced),paidCents:safe(paid),allocatedPaidCents:safe(allocated),unallocatedPaidCents:safe(unallocated),invoiceReceivableCents:safe(invoiced-allocated),contractUncollectedCents:safe(contract-paid),executedUnbilledCents:safe(executed-invoiced)};
}
