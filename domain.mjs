import { randomUUID } from 'node:crypto';

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const money = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
const now = () => new Date().toISOString();
const id = () => randomUUID();
export function requireThat(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const label = (value, max = 100) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
export function wages(terms, claim) {
  const net = claim.minutes - claim.breakMinutes;
  const regularMinutes = Math.min(net, terms.regularMinutes);
  const overtimeMinutes = Math.max(0, net - terms.regularMinutes);
  const regular = Math.round(terms.rate * regularMinutes / (terms.basis === 'hourly' ? 60 : terms.regularMinutes));
  const overtime = Math.round(terms.overtimeRate * overtimeMinutes / 60);
  return { net, regularMinutes, overtimeMinutes, regular, overtime, total: regular + overtime };
}
export function compare(record) {
  const { worker, contractor } = record.claims;
  if (!worker || !contractor) return null;
  const w = wages(record.terms, worker);
  const c = wages(record.terms, contractor);
  return { worker: w, contractor: c, minutes: Math.abs(w.net - c.net), disputed: Math.abs(w.total - c.total),
    undisputed: Math.min(w.total, c.total), mismatch: worker.minutes !== contractor.minutes || worker.breakMinutes !== contractor.breakMinutes };
}
export function balance(records, payments) {
  const amounts = { earned: 0, disputed: 0, paid: 0, advances: 0, pending: 0, minutes: 0, overtime: 0 };
  for (const record of records) {
    const agreement = record.resolution?.status === 'Mutually resolved' ? wages(record.terms, record.resolution) : null;
    const difference = compare(record);
    if (agreement) amounts.earned += agreement.total;
    else if (difference) {
      amounts.earned += difference.undisputed;
      amounts.disputed += difference.disputed;
    }
    const claim = agreement ?? (difference && !difference.mismatch ? difference.worker : null);
    if (claim) {
      amounts.minutes += claim.net;
      amounts.overtime += claim.overtimeMinutes;
    }
  }
  for (const payment of payments) {
    const acknowledged = (payment.resolution?.status === 'Mutually resolved' ? payment.resolution.amount : payment.received) ?? 0;
    amounts.paid += acknowledged;
    if (payment.kind === 'advance') amounts.advances += acknowledged;
    if (payment.received === null) amounts.pending += payment.amount;
  }
  amounts.outstanding = Math.max(0, amounts.earned - amounts.paid);
  amounts.credit = Math.max(0, amounts.paid - amounts.earned);
  return amounts;
}
export function seed() {
  const names = ['Raju','Suresh','Ravi','Lakshmi','Asha','Farida','Manoj','Kavitha','Deepak','Salma','Anil','Meena'];
  const sites = [{ id:'madhapur', name:'Madhapur', contractor:'Arjun' }, { id:'gachibowli', name:'Gachibowli', contractor:'Neha' }];
  const people = names.map((name, index) => ({ id:name.toLowerCase(), name, site:sites[index < 6 ? 0 : 1].id, locale:['hi-IN','te-IN','en-IN'][index % 3] }));
  const terms = { rate:80000, regularMinutes:480, overtimeRate:15000, schedule:'Saturday', basis:'daily', effective:'2020-01-01' };
  const agreements = people.slice(0, 5).map((person, i) => ({ id:id(), worker:person.id, site:person.site, version:1, ...terms, status:i === 0 ? 'Active' : 'Proposed', contractorAt:now(), workerAt:i === 0 ? now() : null }));
  const records = [{ id:id(), worker:'raju', date:today(), terms:agreements[0], claims:{ worker:{minutes:600,breakMinutes:0}, contractor:{minutes:480,breakMinutes:0} }, statements:[], resolution:null, status:'Open' }];
  const payments = [
    { id:id(), worker:'raju', date:today(), amount:20000, received:20000, kind:'advance', method:'Cash' },
    { id:id(), worker:'raju', date:today(), amount:30000, received:25000, kind:'settlement', method:'UPI' }
  ];
  const overtime = [{ id:id(), worker:'raju', date:today(), minutes:120, status:'Approved', at:now(), repliedAt:now() }];
  return { sites, people, agreements, records, payments, clocks:[], overtime, concerns:[], audit:[] };
}
const workClaim = ({minutes, breakMinutes}) => {
  requireThat(integer(minutes, 0, 1440) && integer(breakMinutes, 0, minutes), 'Enter valid working and break minutes.');
  return { minutes, breakMinutes, at:now() };
};
const steps = {none:['in'], in:['break','out'], break:['resume'], resume:['break','out'], out:[]};
function attendance(s,worker,date) {
  const events=s.clocks.filter(x=>x.worker===worker && x.date===date);
  const phase=events.at(-1)?.event ?? 'none';
  let breakMs=0;
  for(let i=0;i<events.length;i++) if(events[i].event==='break')
    breakMs+=(events[i+1] ? Date.parse(events[i+1].at) : Date.now())-Date.parse(events[i].at);
  return {phase,allowed:steps[phase],checkIn:events[0]?.at,checkOut:phase==='out'?events.at(-1).at:null,breakMinutes:Math.floor(breakMs/60000)};
}
export function mutate(s, role, a) {
  const worker = s.people.find(p => p.id === a.worker);
  const workerActions = ['agreementReply','clock','overtime','paymentReply','concern'];
  const contractorActions = ['propose','pay','overtimeReply','site','person','group'];
  requireThat(role === 'worker' || role === 'contractor', 'Choose a demo role.');
  requireThat(!(workerActions.includes(a.type) && role !== 'worker') && !(contractorActions.includes(a.type) && role !== 'contractor'), 'This role cannot perform that action.', 403);
  requireThat(worker || a.type === 'site' || a.type === 'person', 'Choose a worker.');
  const date = a.date ?? today();
  requireThat(isDate(date), 'Choose a valid date.');
  const active = () => s.agreements.filter(x => x.worker === worker.id && x.status === 'Active' && x.effective <= date).sort((x,y) => y.effective.localeCompare(x.effective) || y.version - x.version)[0];
  const record = () => {
    const row = s.records.find(x => x.worker === worker.id && x.date === date);
    requireThat(row, 'No record exists for this date.', 404);
    return row;
  };
  const payment = () => {
    const row = s.payments.find(x => x.id === a.id && x.worker === worker.id);
    requireThat(row, 'Payment unavailable.', 404);
    return row;
  };
  switch (a.type) {
    case 'batch': {
      requireThat(Array.isArray(a.actions) && a.actions.length>=1 && a.actions.length<=6,'Review up to six actions together.');
      for(const [index,part] of a.actions.entries()){
        requireThat(part?.worker===worker.id && ['claim','pay','paymentReply','financialReport'].includes(part.type),'Invalid combined action.');
        try { mutate(s,role,part); }
        catch(error){error.message='Item '+(index+1)+': '+error.message;throw error;}
      }
      return;
    }
    case 'financialReport': {
      requireThat(integer(a.amount,1,100000000) && date<=today() && ['earned','owed','promised','received'].includes(a.meaning) &&
        (a.meaning!=='received'||role==='worker') && ['advance','settlement'].includes(a.kind),'Check the reported amount and meaning.');
      (s.reports ??=[]).push({id:id(),worker:worker.id,role,date,amount:a.amount,meaning:a.meaning,kind:a.kind,at:now()});
      break;
    }
    case 'site':
      requireThat(label(a.name) && label(a.contractor), 'Enter the fictional site and contractor names.');
      s.sites.push({ id:id(), name:a.name.trim(), contractor:a.contractor.trim() });
      break;
    case 'person':
      requireThat(label(a.name) && s.sites.some(x => x.id === a.site) && ['hi-IN','te-IN','en-IN'].includes(a.locale), 'Enter the name, site and language.');
      s.people.push({ id:id(), name:a.name.trim(), site:a.site, locale:a.locale });
      break;
    case 'propose': {
      const { rate, basis, regularMinutes, overtimeRate, schedule, effective } = a;
      requireThat(integer(rate,1,100000000) && integer(overtimeRate,0,100000000) && integer(regularMinutes,1,1440) && ['daily','hourly'].includes(basis) && label(schedule) && isDate(effective) && effective >= today(), 'Check rates, hours, schedule and effective date.');
      const prior = s.agreements.filter(x => x.worker === worker.id);
      for (const x of prior) if (x.status === 'Proposed') x.status = 'Superseded';
      s.agreements.push({ id:id(), worker:worker.id, site:worker.site, version:Math.max(0,...prior.map(x => x.version)) + 1, rate, basis, regularMinutes, overtimeRate, schedule, effective, status:'Proposed', contractorAt:now(), workerAt:null });
      break;
    }
    case 'agreementReply': {
      const row = s.agreements.find(x => x.id === a.id && x.worker === worker.id);
      requireThat(row?.status === 'Proposed' && ['accept','reject','correct'].includes(a.reply), 'This proposal is unavailable.');
      requireThat(a.reply !== 'correct' || label(a.note,1000), 'Describe the requested correction.');
      row.status = {accept:'Active', reject:'Rejected', correct:'Correction requested'}[a.reply];
      row.workerAt = now();
      row.note = a.note;
      break;
    }
    case 'clock': {
      requireThat(date === today(), 'Timestamped attendance applies to today.');
      const clock = s.clocks.filter(x => x.worker === worker.id && x.date === date);
      requireThat(steps[clock.at(-1)?.event ?? 'none'].includes(a.event), 'That attendance step is out of order.');
      if (a.event === 'out' && active() && !s.records.find(x=>x.worker===worker.id && x.date===date)?.claims.worker) {
        const elapsed = Math.floor((Date.now() - Date.parse(clock[0].at)) / 60000);
        const breaks = clock.reduce((total, x, i) => x.event === 'resume' ? total + Date.parse(x.at) - Date.parse(clock[i-1].at) : total, 0);
        mutate(s, role, { type:'claim', worker:worker.id, date, minutes:elapsed, breakMinutes:Math.floor(breaks / 60000) });
      }
      s.clocks.push({ worker:worker.id, date, event:a.event, at:now() });
      break;
    }
    case 'claim': {
      requireThat(date <= today(), 'Work claims cannot be future-dated.');
      let row = s.records.find(x => x.worker === worker.id && x.date === date);
      const claim = workClaim(a);
      requireThat(!row?.claims[role], 'Your original claim is already recorded. Use a resolution to propose a correction.', 409);
      if (!row) {
        const terms = active();
        requireThat(terms, 'An active agreement is required for this date.');
        row = { id:id(), worker:worker.id, date, terms, claims:{}, statements:[], resolution:null, status:'Awaiting response' };
        s.records.push(row);
      }
      row.claims[role] = claim;
      const difference = compare(row);
      row.status = !difference ? (role === 'worker' ? 'Awaiting contractor response' : 'Awaiting worker response') : difference.mismatch ? 'Open' : 'Confirmed';
      break;
    }
    case 'group': {
      requireThat(Array.isArray(a.workers) && a.workers.length > 0 && a.workers.length <= 20 && new Set(a.workers).size === a.workers.length, 'Choose distinct workers.');
      for (const person of a.workers) mutate(s, role, { ...a, type:'claim', worker:person });
      break;
    }
    case 'statement': {
      const row = record();
      requireThat(compare(row)?.mismatch && label(a.note,1000), 'Enter a statement for an open discrepancy.');
      row.statements.push({ role, note:a.note, at:now() });
      break;
    }
    case 'resolution': {
      const row = record();
      requireThat(row.status !== 'Mutually resolved' && compare(row)?.mismatch, 'This record has no open discrepancy.');
      const claim = workClaim(a);
      row.resolution = { ...claim, id:id(), by:role, status:'Resolution proposed' };
      row.status = row.resolution.status;
      break;
    }
    case 'resolutionReply': {
      const row = record();
      requireThat(row.resolution?.id === a.id && row.resolution?.by !== role && row.status === 'Resolution proposed' && ['accept','decline'].includes(a.reply), 'This resolution is unavailable.');
      row.status = row.resolution.status = a.reply === 'accept' ? 'Mutually resolved' : 'Unresolved';
      row.resolution.repliedAt = now();
      break;
    }
    case 'overtime':
      requireThat(integer(a.minutes,1,1440) && date >= today(), 'Enter valid overtime minutes and date.');
      s.overtime.push({ id:id(), worker:worker.id, date, minutes:a.minutes, status:'Pending', at:now() });
      break;
    case 'overtimeReply': {
      const row = s.overtime.find(x => x.id === a.id && x.worker === worker.id);
      requireThat(row?.status === 'Pending' && ['Approved','Rejected','Needs clarification'].includes(a.reply), 'This request is unavailable.');
      row.status = a.reply;
      row.repliedAt = now();
      break;
    }
    case 'pay':
      requireThat(integer(a.amount,1,100000000) && ['Cash','UPI','Unspecified'].includes(a.method) && ['advance','settlement'].includes(a.kind) && date <= today(), 'Check payment amount, date, method and type.');
      s.payments.push({ id:id(), worker:worker.id, date, amount:a.amount, received:null, kind:a.kind, method:a.method, at:now() });
      break;
    case 'paymentReply': {
      const row = payment();
      requireThat(row.received === null && integer(a.received,0,100000000), 'This payment is unavailable or the amount is invalid.');
      row.received = a.received;
      row.receivedAt = now();
      break;
    }
    case 'paymentCorrection': {
      const row = payment();
      requireThat(row.received !== null && row.resolution?.status !== 'Mutually resolved' && integer(a.amount,0,100000000), 'Choose an acknowledged payment and a valid corrected amount.');
      row.resolution = { id:id(), amount:a.amount, by:role, status:'Resolution proposed', at:now() };
      break;
    }
    case 'paymentCorrectionReply': {
      const row = payment();
      const proposal = row.resolution;
      requireThat(proposal?.id === a.proposal && proposal.by !== role && proposal.status === 'Resolution proposed' && ['accept','decline'].includes(a.reply), 'This correction is unavailable.');
      proposal.status = a.reply === 'accept' ? 'Mutually resolved' : 'Unresolved';
      proposal.repliedAt = now();
      break;
    }
    case 'concern':
      requireThat(label(a.note,1000), 'Enter your private concern.');
      s.concerns.push({ worker:worker.id, note:a.note, at:now() });
      break;
    default:
      requireThat(false, 'Unknown action.');
  }
  s.audit.push({ role, type:a.type, worker:worker?.id, date, at:now(), details: a.type === 'concern' ? {} : a });
}
export function view(s, role, worker) {
  const relevant = rows => rows.filter(r => role === 'contractor' || r.worker === worker);
  const date = today();
  const monday = new Date(date + 'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const period = (person, start) => balance(
    s.records.filter(x => x.worker === person && x.date >= start && x.date <= date),
    s.payments.filter(x => x.worker === person && x.date >= start && x.date <= date)
  );
  const profiles = s.people.filter(p => role === 'contractor' || p.id === worker);
  return {
    ...s, today:date, reports:relevant(s.reports ?? []), attendance:Object.fromEntries(profiles.map(p=>[p.id,attendance(s,p.id,date)])),
    agreements:relevant(s.agreements),
    records:relevant(s.records).map(row => ({ ...row, comparison:compare(row) })),
    payments:relevant(s.payments), clocks:relevant(s.clocks), overtime:relevant(s.overtime),
    concerns:role === 'worker' ? relevant(s.concerns) : [],
    audit:relevant(s.audit).filter(x => x.type !== 'concern'),
    balances:Object.fromEntries(profiles.map(p => [p.id, balance(s.records.filter(x => x.worker === p.id), s.payments.filter(x => x.worker === p.id))])),
    periods:Object.fromEntries(profiles.map(p => [p.id, { today:period(p.id,date), week:period(p.id,monday.toISOString().slice(0,10)) }]))
  };
}
