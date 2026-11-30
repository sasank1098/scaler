import { wages } from './domain.mjs';

const inr = paise => 'INR ' + (paise/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const hours = minutes => (minutes/60).toFixed(2) + ' h';
const printable = value => String(value).replace(/[^\x20-\x7E]/g,'?').replace(/[\\()]/g,'\\$&');

export function wagePdf(state, worker) {
  const totals=state.balances[worker];
  const person=state.people.find(x=>x.id===worker);
  const lines=[
    {title:true,text:'ShramVaani Wage Statement'},
    {text:'Generated '+state.today+' (Asia/Kolkata)'},
    {text:'Worker reference: '+worker},
    ...(/^[\x20-\x7E]+$/.test(person.name)?[{text:'Worker: '+person.name.slice(0,80)}]:[]),
    {text:'Undisputed earnings: '+inr(totals.earned)+'   Outstanding: '+inr(totals.outstanding)},
    {text:'Paid / received: '+inr(totals.paid)+'   Advances received: '+inr(totals.advances)},
    {text:'Disputed wages: '+inr(totals.disputed)+'   Pending receipts: '+inr(totals.pending)},
    {text:''}, {title:true,text:'Work and overtime'}
  ];
  if (!state.records.length) lines.push({text:'No work claims recorded.'});
  for (const row of [...state.records].sort((a,b)=>a.date.localeCompare(b.date))) {
    const t=row.terms;
    lines.push({text:row.date+'   '+row.status});
    lines.push({text:'  Rate '+inr(t.rate)+' / '+(t.basis==='daily'?'day':'hour')+'   Overtime rate '+inr(t.overtimeRate)+' / hour'});
    for (const [side,claim] of Object.entries(row.claims)) {
      const amount=wages(t,claim);
      lines.push({text:'  '+side+': '+hours(amount.regularMinutes)+' regular, '+hours(amount.overtimeMinutes)+' overtime, '+hours(claim.breakMinutes)+' break = '+inr(amount.total)});
    }
    if (row.resolution?.status==='Mutually resolved') {
      const amount=wages(t,row.resolution);
      lines.push({text:'  Resolved: '+hours(amount.net)+' net, '+hours(amount.overtimeMinutes)+' overtime = '+inr(amount.total)});
    } else if (row.comparison?.mismatch) lines.push({text:'  Disputed '+inr(row.comparison.disputed)+'   Undisputed '+inr(row.comparison.undisputed)});
    lines.push({text:''});
  }
  lines.push({title:true,text:'Payments and advances'});
  if (!state.payments.length) lines.push({text:'No payments recorded.'});
  for (const row of [...state.payments].sort((a,b)=>a.date.localeCompare(b.date))) {
    lines.push({text:row.date+'   '+row.kind+'   '+row.method+'   Reported '+inr(row.amount)});
    lines.push({text:row.received===null?'  Pending receipt':'  Reported received '+inr(row.received)});
    if (row.resolution?.status==='Mutually resolved') lines.push({text:'  Mutually corrected receipt '+inr(row.resolution.amount)});
    else if(row.received!==null && row.received!==row.amount) lines.push({text:'  Payment discrepancy '+inr(Math.abs(row.amount-row.received))});
  }
  lines.push({text:''},{text:'Amounts reflect recorded contractual wages and receipts.'});
  const objects=['','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const title=Buffer.from('\ufeffShramVaani wage statement - '+person.name,'utf16le').swap16().toString('hex');
  objects.push('<< /Title <'+title+'> >>');
  const pages=[];
  for (let start=0;start<lines.length;start+=40) {
    const stream=lines.slice(start,start+40).map((line,index)=>
      'BT /F1 '+(line.title?16:11)+' Tf 46 '+(790-index*18)+' Td ('+printable(line.text)+') Tj ET').join('\n')+
      '\nBT /F1 10 Tf 46 32 Td (ShramVaani | Page '+(pages.length+1)+') Tj ET';
    const page=objects.length+1;
    pages.push(page+' 0 R');
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(page+1)+' 0 R >>');
    objects.push('<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream');
  }
  objects[0]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.join(' ')+'] >>';
  let result='%PDF-1.4\n';
  const offsets=objects.map((object,index)=>{
    const offset=result.length;
    result+=(index+1)+' 0 obj\n'+object+'\nendobj\n';
    return String(offset).padStart(10,'0')+' 00000 n \n';
  });
  return Buffer.from(result+'xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.join('')+
    'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R /Info 4 0 R >>\nstartxref\n'+result.length+'\n%%EOF\n');
}
