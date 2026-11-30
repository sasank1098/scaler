import { intent, speak } from './voice.mjs';
const $ = id => document.getElementById(id);
const real=location.pathname==='/workspace';
const relationship=()=>$('relationship').value;
const role = () => account?.role ?? $('role').value;
const worker = () => real ? state?.people[0]?.id : $('worker').value || localStorage.getItem('shram-demo-worker') || 'raju';
const locale = () => $('locale').value;
const currency = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});
const money = value => currency.format(value/100);
const hours = minutes => new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(minutes/60) + ' h';
let state, account, pending, lastSpoken='', loading=0, saving=false;
const voiceText={
  'en-IN':{title:'What would you like to do?',worker:'Try “How much money is pending?”',contractor:'Try “Worked eight hours today.”',input:'Or type a command…',send:'Send',listen:'Listening…',confirm:'Say confirm or cancel.',unavailable:'Microphone recognition is unavailable.',voice:'A matching voice is unavailable.',notice:'Your browser may send audio to its speech provider. ShramVaani does not store recordings.'},
  'hi-IN':{title:'आप क्या करना चाहते हैं?',worker:'कहें “कितना बकाया है?”',contractor:'कहें “आज आठ घंटे काम किया।”',input:'या लिखकर भेजें…',send:'भेजें',listen:'सुन रहे हैं…',confirm:'हाँ या नहीं कहें।',unavailable:'माइक्रोफ़ोन से पहचान उपलब्ध नहीं है।',voice:'इस भाषा की आवाज़ उपलब्ध नहीं है।',notice:'ब्राउज़र आवाज़ को अपनी पहचान सेवा तक भेज सकता है। श्रमवाणी रिकॉर्डिंग नहीं रखता।'},
  'te-IN':{title:'మీరు ఏమి చేయాలనుకుంటున్నారు?',worker:'“బాకీ ఎంత?” అని అడగండి.',contractor:'“ఈ రోజు ఎనిమిది గంటలు పని చేశారు” అని చెప్పండి.',input:'లేదా టైప్ చేయండి…',send:'పంపండి',listen:'వింటున్నాము…',confirm:'అవును లేదా కాదు అని చెప్పండి.',unavailable:'మైక్రోఫోన్ గుర్తింపు అందుబాటులో లేదు.',voice:'ఈ భాషకు సరైన స్వరం అందుబాటులో లేదు.',notice:'మీ బ్రౌజర్ ఆడియోను తన గుర్తింపు సేవకు పంపవచ్చు. శ్రమవాణి రికార్డింగ్‌లను నిల్వ చేయదు.'}
};
const voiceCopy=()=>voiceText[locale()] ?? voiceText['en-IN'];
function voiceLabels() {
  const t=voiceCopy();
  $('voice-title').textContent=t.title;
  $('voice-example').textContent=t[role()];
  $('transcript').placeholder=t.input;
  $('transcript').setAttribute('aria-label',t.input);
  $('voice-send').textContent=t.send;
  $('speech-notice').textContent=t.notice;
}
async function api(path,body) {
  const response=await fetch(path,body===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
const node = (tag,text,cls) => {
  const element=document.createElement(tag);
  if (text!==undefined) element.textContent=text;
  if (cls) element.className=cls;
  return element;
};
const button=(text,handler) => {
  const element=node('button',text);
  element.type='button';
  element.addEventListener('click',handler);
  return element;
};
const show = (text, read=false) => {
  $('message').textContent=text;
  if (read) {
    lastSpoken=text;
    if (!speak(text,locale())) $('message').textContent += ' · '+voiceCopy().voice;
  }
};
const person = id => state.people.find(x=>x.id===id)?.name ?? id;
const siteName = id => state.sites.find(x=>x.id===id)?.name ?? id;
const selected = rows => rows.filter(x=>x.worker===worker());
const mark = text => node('span',text,'badge');
const offer = (type,fields,summary) => review({type,worker:worker(),...fields},summary);
function agreement(row) {
  const rate=money(row.rate), overtime=money(row.overtimeRate), period=row.regularMinutes/60;
  if (locale()==='hi-IN') return `${row.basis==='daily'?'रोज़ की':'प्रति घंटे की'} मज़दूरी ${rate}। नियमित काम ${period} घंटे। ओवरटाइम ${overtime} प्रति घंटा। भुगतान ${row.schedule}। लागू तारीख ${row.effective}।`;
  if (locale()==='te-IN') return `${row.basis==='daily'?'రోజు':'గంట'} కూలి ${rate}. సాధారణ పని ${period} గంటలు. అదనపు పనికి గంటకు ${overtime}. చెల్లింపు ${row.schedule}. అమలు తేదీ ${row.effective}.`;
  return `${rate} per ${row.basis==='daily'?'day':'hour'} · ${period} regular hours · ${overtime} per overtime hour · Payment ${row.schedule} · Effective ${row.effective}`;
}
function describe(a) {
  const name=person(a.worker);
  if (locale()!=='en-IN') {
    const hi=locale()==='hi-IN';
    if(a.type==='propose') return agreement(a);
    if(a.type==='claim') return hi?`${name} के लिए ${a.minutes} मिनट काम और ${a.breakMinutes} मिनट का ब्रेक दर्ज करें?`:`${name} కోసం ${a.minutes} నిమిషాల పని, ${a.breakMinutes} నిమిషాల విరామం నమోదు చేయాలా?`;
    if(a.type==='paymentReply') return hi?`${money(a.received)} मिले, इसकी पुष्टि करें?`:`${money(a.received)} అందినట్లు నిర్ధారించాలా?`;
    if(a.type==='pay') return hi?`${name} का ${money(a.amount)} ${a.kind==='advance'?'अग्रिम':'मज़दूरी भुगतान'} ${a.method} से दर्ज करें?`:`${name} కోసం ${money(a.amount)} ${a.kind==='advance'?'ముందస్తు':'కూలి చెల్లింపు'} ${a.method} ద్వారా నమోదు చేయాలా?`;
    if(a.type==='agreementReply') return hi?`समझौता ${a.reply==='accept'?'स्वीकार':a.reply==='reject'?'अस्वीकार':'सुधार के लिए भेजें'} करें?`:`ఒప్పందాన్ని ${a.reply==='accept'?'అంగీకరించాలా':a.reply==='reject'?'తిరస్కరించాలా':'సవరణకు పంపాలా'}?`;
    if(a.type==='clock') return (hi?{in:'काम शुरू करें?',out:'काम समाप्त करें?',break:'ब्रेक शुरू करें?',resume:'ब्रेक खत्म करें?'}:{in:'పని మొదలు పెట్టాలా?',out:'పని ముగించాలా?',break:'విరామం ప్రారంభించాలా?',resume:'విరామం ముగించాలా?'})[a.event];
  }
  const breakText = a.breakMinutes ? ' including ' + hours(a.breakMinutes) + ' break' : '';
  const descriptions = {
    propose:()=>`Propose terms for ${name} at ${siteName(state.people.find(x=>x.id===a.worker)?.site)}. ${agreement(a)}`,
    claim:()=>`Record ${hours(a.minutes)}${breakText} for ${name} on ${a.date ?? state.today}.`,
    group:()=>`Record ${hours(a.minutes)} for ${a.workers.map(person).join(', ')} on ${a.date ?? state.today}.`,
    resolution:()=>`Propose ${hours(a.minutes)}${breakText} for ${name} on ${a.date ?? state.today}.`,
    paymentReply:()=>`Confirm reporting receipt of ${money(a.received)} for ${name}.`,
    pay:()=>`Record a ${money(a.amount)} ${a.kind} for ${name} via ${a.method} on ${a.date ?? state.today}.`,
    paymentCorrection:()=>`Propose a corrected receipt of ${money(a.amount)} for ${name}.`,
    paymentCorrectionReply:()=>`${a.reply} the proposed payment correction for ${name}.`,
    agreementReply:()=>`${a.reply} agreement for ${name}.`,
    resolutionReply:()=>`${a.reply} resolution for ${name} on ${a.date ?? state.today}.`,
    clock:()=>({in:'Check in',out:'Check out',break:'Start break',resume:'End break'}[a.event])+' for '+name+'.',
    overtime:()=>`Request ${hours(a.minutes)} overtime for ${name} on ${a.date ?? state.today}.`,
    overtimeReply:()=>`Mark the overtime request for ${name} as ${a.reply.toLowerCase()}.`,
    statement:()=>`Save your statement for ${a.date ?? state.today}. ${a.note}`,
    concern:()=>`Save this concern privately in the worker view. ${a.note}`,
    site:()=>`Add ${a.name} for contractor ${a.contractor}.`,
    person:()=>`Add ${a.name} to ${siteName(a.site)}.`
  };
  return descriptions[a.type]?.() ?? 'Reset this browser’s fictional demo records?';
}
function review(action,summary=describe(action),read=false) {
  if (saving) return;
  pending={role:role(),relationship:relationship(),key:crypto.randomUUID(),confirmed:true,action};
  $('summary').textContent=summary;
  $('review-status').textContent='';
  $('review').returnValue='';
  if (!$('review').open) $('review').showModal();
  if (read) show(summary,true);
}
$('review').addEventListener('close',async () => {
  if ($('review').returnValue!=='confirm' || !pending) { pending=null; return; }
  saving=true;
  const request=pending;
  pending=null;
  try {
    let response;
    const options={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)};
    const endpoint=real?'/api/work/action':'/api/action';
    try { response=await fetch(endpoint,options); } catch { response=await fetch(endpoint,options); }
    const payload=await response.json();
    if (!response.ok) throw Error(payload.error);
    await refresh();
    const a=request.action;
    const record=state?.records.find(x=>x.worker===a.worker && x.date===(a.date ?? state.today));
    const result=a.type==='clock' && a.event==='out' && record?.claims.worker;
    if (result) {
      const net=result.minutes-result.breakMinutes;
      show(`Checked out. Elapsed ${hours(result.minutes)}, break ${hours(result.breakMinutes)}, net ${hours(net)}, regular ${hours(Math.min(net,record.terms.regularMinutes))}, overtime ${hours(Math.max(0,net-record.terms.regularMinutes))}.`,true);
    } else show(a.type==='reset'?'Demo reset.':'Saved.');
  } catch(error) { show(error.message); }
  finally { saving=false; }
});
function fields(title, specs, onSubmit) {
  const details=node('details');
  const form=node('form',undefined,'fields');
  details.append(node('summary',title),form);
  for (const [name,label,type,value] of specs) {
    const wrapper=node('label',label);
    const input=node(Array.isArray(type)?'select':'input');
    if (Array.isArray(type)) for (const option of type) {
      const [id,caption]=Array.isArray(option)?option:[option,option];
      input.add(new Option(caption,id));
    } else {
      input.type=type;
      if (type==='number') { input.min='0'; input.step='0.01'; }
      if (type==='text') input.maxLength=1000;
    }
    input.name=name;
    if (value!==undefined) input.value=value;
    input.required=true;
    wrapper.append(input);
    form.append(wrapper);
  }
  form.append(node('button','Review'));
  form.addEventListener('submit',event=>{event.preventDefault();onSubmit(Object.fromEntries(new FormData(form)));});
  return details;
}
const dateField = () => ['date','Date','date',state.today];
const claimFields = () => [['minutes','Hours including breaks','number',8],['breakMinutes','Break minutes','number',0]];
const hoursInput = values => ({...values,minutes:Math.round(Number(values.minutes)*60),breakMinutes:Number(values.breakMinutes)});
function card(id,title) {
  const section=node('section',undefined,'card');
  section.id=id;
  section.append(node('h2',title));
  $('content').append(section);
  return section;
}
function render() {
  const isWorker=role()==='worker';
  const profile=state.people.find(x=>x.id===worker());
  $('site').textContent=(siteName(profile?.site) ?? 'Hyderabad').toUpperCase()+' WORKSPACE';
  $('greeting').textContent=isWorker?`Hello, ${profile?.name ?? 'worker'}`:'Contractor dashboard';
  voiceLabels();
  $('export-pdf').href=real?'/api/work/statement?'+new URLSearchParams({relationship:relationship()}):'/api/statement?'+new URLSearchParams({worker:worker()});
  const totals=state.balances[worker()];
  $('metrics').replaceChildren();
  for (const [label,value] of [['Undisputed earnings',totals.earned],['Outstanding balance',totals.outstanding],['Disputed wages',totals.disputed]]) {
    const tile=node('div',undefined,'metric');
    tile.append(node('span',label),node('strong',money(value)));
    $('metrics').append(tile);
  }
  $('content').replaceChildren();
  const agreements=card('agreements','Work agreements');
  for (const row of selected(state.agreements).slice().reverse()) {
    const item=node('article');
    item.append(node('h3',`Agreement v${row.version}`),mark(row.status),node('p',agreement(row)));
    const tools=node('div',undefined,'tools');
    tools.append(button('Listen',()=>show(agreement(row),true)));
    if (isWorker && row.status==='Proposed') {
      for (const [caption,reply] of [['Accept','accept'],['Reject','reject']]) tools.append(button(caption,()=>offer('agreementReply',{id:row.id,reply})));
      item.append(fields('Request a correction',[['note','Correction','text']],values=>offer('agreementReply',{id:row.id,reply:'correct',...values})));
    }
    if (row.note) item.append(node('p',row.note));
    item.append(tools);
    agreements.append(item);
  }
  if (!isWorker) agreements.append(fields('Propose a new version',[
    ['rate','Rate in rupees','number',800],['basis','Rate type',['daily','hourly']],['regularMinutes','Regular hours','number',8],
    ['overtimeRate','Overtime rupees per hour','number',150],['schedule','Payment schedule','text','Saturday'],['effective','Effective date','date',state.today]
  ],a=>offer('propose',{...a,rate:Math.round(a.rate*100),regularMinutes:Math.round(a.regularMinutes*60),overtimeRate:Math.round(a.overtimeRate*100)})));
  const work=card('hours','Work hours');
  if (isWorker) {
    const tools=node('div',undefined,'tools');
    for (const [caption,event] of [['Check in','in'],['Start break','break'],['End break','resume'],['Check out','out']])
      tools.append(button(caption,()=>offer('clock',{event})));
    work.append(tools);
    for (const event of selected(state.clocks).slice(-6)) work.append(node('p',event.event+' · '+new Date(event.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})));
  }
  work.append(fields('Submit independent hours',[dateField(),...claimFields()],a=>offer('claim',hoursInput(a))));
  for (const row of selected(state.records).slice().reverse()) {
    const item=node('article');
    item.append(node('h3',row.date),mark(row.status));
    for (const [side,claim] of Object.entries(row.claims)) item.append(node('p',`${side} · ${hours(claim.minutes-claim.breakMinutes)} net · ${hours(claim.breakMinutes)} break`));
    work.append(item);
  }
  const disputes=card('disputes','Disputes');
  for (const row of selected(state.records).filter(x=>x.comparison?.mismatch)) {
    const item=node('article');
    const c=row.comparison;
    const summary=locale()==='hi-IN'?`काम के रिकॉर्ड में ${c.minutes} मिनट का अंतर है। विवादित मज़दूरी ${money(c.disputed)} है।`:
      locale()==='te-IN'?`పని రికార్డుల్లో ${c.minutes} నిమిషాల తేడా ఉంది. వివాదంలో ఉన్న కూలి ${money(c.disputed)}.`:
      `${hours(c.minutes)} difference. ${money(c.disputed)} disputed and ${money(c.undisputed)} undisputed.`;
    item.append(node('h3',row.date),mark(row.status),node('p',`Worker ${money(c.worker.total)} · Contractor ${money(c.contractor.total)}`),node('p',summary),button('Listen',()=>show(summary,true)));
    for (const statement of row.statements) item.append(node('p',statement.role+' · '+statement.note));
    if (row.resolution) {
      item.append(node('p',`${row.resolution.by} proposed ${hours(row.resolution.minutes-row.resolution.breakMinutes)} net.`));
      if (row.status==='Resolution proposed' && row.resolution.by!==role()) {
        const tools=node('div',undefined,'tools');
        for (const reply of ['accept','decline']) tools.append(button(reply+' resolution',()=>offer('resolutionReply',{date:row.date,id:row.resolution.id,reply})));
        item.append(tools);
      }
    }
    if (row.status!=='Mutually resolved') item.append(
      fields('Add a statement',[['note','Statement','text']],a=>offer('statement',{date:row.date,...a})),
      fields('Propose resolution',claimFields(),a=>offer('resolution',{date:row.date,...hoursInput(a)})));
    disputes.append(item);
  }
  for (const row of selected(state.payments).filter(x=>x.received!==null && x.received!==x.amount && x.resolution?.status!=='Mutually resolved'))
    disputes.append(node('p',`Payment discrepancy · ${row.date} · ${money(Math.abs(row.amount-row.received))}`));
  if (isWorker) {
    disputes.append(fields('Private concern',[['note','Concern visible in worker view','text']],a=>offer('concern',a)));
    for (const concern of selected(state.concerns)) disputes.append(node('p','Private · '+concern.note));
  }
  const payments=card('payments','Payments and advances');
  if (!isWorker) payments.append(fields('Record a payment',[dateField(),['amount','Amount in rupees','number'],['method','Method',['Cash','UPI']],['kind','Type',['settlement','advance']]],a=>offer('pay',{...a,amount:Math.round(a.amount*100)})));
  for (const row of selected(state.payments).slice().reverse()) {
    const item=node('article');
    const status=row.resolution?.status ?? (row.received===null?'Pending acknowledgment':row.received===row.amount?'Acknowledged':'Disputed');
    item.append(node('h3',`${money(row.amount)} · ${row.kind}`),mark(status),node('p',row.date+' · '+row.method));
    if (row.received!==null) item.append(node('p','Worker reported receiving '+money(row.received)));
    if (row.resolution) {
      item.append(node('p','Corrected receipt '+money(row.resolution.amount)+' · proposed by '+row.resolution.by));
      if (row.resolution.status==='Resolution proposed' && row.resolution.by!==role()) {
        const tools=node('div',undefined,'tools');
        for (const reply of ['accept','decline']) tools.append(button(reply+' correction',()=>offer('paymentCorrectionReply',{id:row.id,proposal:row.resolution.id,reply})));
        item.append(tools);
      }
    }
    if (row.received!==null && row.resolution?.status!=='Mutually resolved')
      item.append(fields('Propose a payment correction',[['amount','Corrected amount in rupees','number',row.received/100]],a=>offer('paymentCorrection',{id:row.id,amount:Math.round(a.amount*100)})));
    if (isWorker && row.received===null) item.append(fields('Report receipt',[['received','Rupees received','number',row.amount/100]],a=>offer('paymentReply',{id:row.id,received:Math.round(a.received*100)})));
    payments.append(item);
  }
  const overtime=card('overtime','Overtime requests');
  if (isWorker) overtime.append(fields('Request overtime',[dateField(),['minutes','Extra hours','number',2]],a=>offer('overtime',{date:a.date,minutes:Math.round(a.minutes*60)})));
  for (const row of selected(state.overtime)) {
    const item=node('article');
    item.append(node('p',row.date+' · '+hours(row.minutes)),mark(row.status));
    if (!isWorker && row.status==='Pending') for (const reply of ['Approved','Rejected','Needs clarification'])
      item.append(button(reply,()=>offer('overtimeReply',{id:row.id,reply})));
    overtime.append(item);
  }
  if (!isWorker && !real) {
    const team=card('team','Team and worksites');
    for (const site of state.sites) team.append(node('p',site.name+' · '+site.contractor));
    team.append(fields('Add worksite',[['name','Site','text'],['contractor','Contractor','text']],a=>offer('site',a)),
      fields('Add person',[['name','Name','text'],['site','Site',state.sites.map(x=>[x.id,x.name])],['locale','Language',[['en-IN','English'],['hi-IN','Hindi'],['te-IN','Telugu']]]],a=>offer('person',a)));
  }
  const audit=card('audit','Activity history');
  for (const item of selected(state.audit).slice().reverse()) audit.append(node('p',item.type+' · '+item.role+' · '+new Date(item.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})));
}
async function refresh() {
  const ticket=++loading;
  const id=worker();
  try {
    if (real && !relationship()) return;
    let result=await api(real?'/api/work/state?'+new URLSearchParams({relationship:relationship()}):'/api/state?'+new URLSearchParams({role:role(),worker:id}));
    if (!real && !result.people.some(x=>x.id===id))
      result=await api('/api/state?'+new URLSearchParams({role:role(),worker:'raju'}));
    if (ticket!==loading) return;
    state=result;
    if (!real) {
      $('worker').replaceChildren(...state.people.map(x=>new Option(x.name,x.id,false,x.id===id)));
      localStorage.setItem('shram-demo-worker',worker());
    }
    render();
  } catch(error) { if (ticket===loading) show(error.message); }
}
function respond(question) {
  const {person:id,query}=question;
  const totals=state.balances[id] ?? state.balances[worker()];
  if (query==='agreement') {
    const terms=state.agreements.filter(x=>x.worker===id && (x.status==='Proposed' || x.status==='Active')).slice().reverse()[0];
    if (terms) return agreement(terms);
    return locale()==='hi-IN'?'कोई समझौता उपलब्ध नहीं है।':locale()==='te-IN'?'ఒప్పందం అందుబాటులో లేదు.':'No agreement is available.';
  }
  if (query==='schedule') return state.agreements.filter(x=>x.worker===id && x.status==='Active' && x.effective<=state.today).sort((a,b)=>b.effective.localeCompare(a.effective)||b.version-a.version)[0]?.schedule ?? 'No active payment schedule.';
  if (query==='deductions') return `Recorded advances acknowledged by the worker total ${money(totals.advances)}. No discretionary deductions are applied.`;
  if (query==='disputes') return state.records.filter(x=>x.status==='Open'||x.status==='Unresolved'||x.status==='Resolution proposed').map(x=>person(x.worker)+' '+x.date).join(', ') || 'No unresolved work discrepancies.';
  if (query==='acknowledgments') return state.payments.filter(x=>x.received===null).map(x=>person(x.worker)+' '+money(x.amount)).join(', ') || 'No pending payment acknowledgments.';
  if (query==='overtime') return state.records.filter(x=>x.comparison?.worker.overtimeMinutes||x.comparison?.contractor.overtimeMinutes).map(x=>person(x.worker)+' '+x.date).join(', ') || 'No comparable overtime claims.';
  if (query==='period') {
    const p=state.periods[id][question.week?'week':'today'];
    return `${question.week?'This week':'Today'} · ${money(p.earned)} undisputed earnings · ${hours(p.minutes)} confirmed work · ${hours(p.overtime)} confirmed overtime · ${money(p.advances)} acknowledged advances.`;
  }
  const amount=money(question.all?Object.values(state.balances).reduce((n,x)=>n+x.outstanding,0):totals.outstanding);
  if (locale()==='hi-IN') return `बकाया राशि ${amount} है। विवादित मज़दूरी ${money(totals.disputed)} है।`;
  if (locale()==='te-IN') return `బాకీ మొత్తం ${amount}. వివాదంలో ఉన్న కూలి ${money(totals.disputed)}.`;
  return `Outstanding balance ${amount}. Disputed wages ${money(totals.disputed)}. Acknowledged advances ${money(totals.advances)}.`;
}
function command(text) {
  if (!state) return;
  const result=intent(text,{role:role(),worker:worker(),state,reviewing:!!pending});
  if (result.confirm||result.cancel) $('review').close(result.confirm?'confirm':'cancel');
  else if (result.repeat && lastSpoken) show(lastSpoken,true);
  else if (result.action) review(result.action,describe(result.action),true);
  else if (result.query) show(respond(result),true);
  else show(result.error ?? 'There is no previous response to repeat.',true);
}
$('voice-form').addEventListener('submit',event=>{event.preventDefault();command($('transcript').value);});
function listen(control) {
  const Recognition=window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const reviewing=control.id==='voice-confirm';
  const status=text=>reviewing?$('review-status').textContent=text:show(text);
  if (!Recognition) return status(voiceCopy().unavailable);
  globalThis.speechSynthesis?.cancel();
  const mic=new Recognition();
  mic.lang=locale();
  mic.onstart=()=>{ control.setAttribute('aria-pressed','true'); status(voiceCopy().listen); };
  mic.onend=()=> control.setAttribute('aria-pressed','false');
  mic.onerror=()=>status(voiceCopy().unavailable);
  mic.onresult=event=>{
    const text=event.results[0][0].transcript;
    if (reviewing) {
      const result=intent(text,{role:role(),worker:worker(),state,reviewing:true});
      if (result.confirm||result.cancel) $('review').close(result.confirm?'confirm':'cancel');
      else status(voiceCopy().confirm);
    } else {
      $('transcript').value=text;
      command(text);
    }
  };
  try { mic.start(); } catch { status('Could not start the microphone.'); }
}
for (const id of ['mic','voice-confirm']) $(id).addEventListener('click',()=>listen($(id)));
$('role').addEventListener('change',()=>{localStorage.setItem('shram-demo-role',role());refresh();});
$('worker').addEventListener('change',()=>{localStorage.setItem('shram-demo-worker',worker());refresh();});
$('locale').addEventListener('change',()=>{
  localStorage.setItem(real?'shram-work-language':'shram-demo-language',locale());
  if(state) render(); else voiceLabels();
});
$('reset').addEventListener('click',()=>offer('reset',{}));
$('export').addEventListener('click',()=>{
  if (!state) return;
  const statement={person:person(worker()),date:state.today,balance:state.balances[worker()],agreements:selected(state.agreements),work:selected(state.records),payments:selected(state.payments)};
  const url=URL.createObjectURL(new Blob([JSON.stringify(statement,null,2)],{type:'application/json'}));
  const link=node('a');
  link.href=url;
  link.download='ShramVaani-statement.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function openRelationship() {
  state=null;
  $('content').replaceChildren();
  $('metrics').replaceChildren();
  for (const id of ['overview','voice']) $(id).hidden=!relationship();
  if (relationship()) localStorage.setItem('shram-relationship-'+account.id,relationship());
  return refresh();
}
async function loadWorkspace() {
  const {user,relationships}=await api('/api/work');
  account=user;
  const preferred=localStorage.getItem('shram-relationship-'+account.id);
  $('workspace-label').textContent=account.name+' · '+account.role;
  $('relationship').replaceChildren(...relationships.map(row=>new Option(
    row.site+' · '+(account.role==='contractor'?row.worker:row.contractor),row.id,false,row.id===preferred)));
  $('relationship-field').hidden=!relationships.length;
  await openRelationship();
}
function connectionPanel() {
  const panel=$('connections');
  panel.hidden=false;
  panel.append(node('h2',role()==='contractor'?'Invite a worker':'Join a worksite'));
  const form=node('form',undefined,'connection-form');
  const label=node('label',role()==='contractor'?'Worksite name':'Invitation code');
  const input=node('input');
  input.required=true;
  input.maxLength=role()==='contractor'?100:20;
  input.autocomplete='off';
  label.append(input);
  form.append(label,node('button',role()==='contractor'?'Create code':'Review invitation'));
  const output=node('div');
  output.setAttribute('aria-live','polite');
  panel.append(form,output);
  panel.append(button('Refresh work relationships',()=>loadWorkspace().catch(error=>show(error.message))));
  form.onsubmit=async event=>{
    event.preventDefault();
    const value=input.value.trim();
    try {
      if (role()==='contractor') {
        const {code}=await api('/api/work/invite',{site:value});
        output.replaceChildren(node('p','Share this single-use code with the worker. It expires in seven days.'),node('strong',code,'invite-code'));
        return;
      }
      const {site,contractor}=await api('/api/work/invitation',{code:value});
      const tools=node('div',undefined,'tools');
      for (const decision of ['accept','decline']) tools.append(button(decision==='accept'?'Accept invitation':'Decline invitation',async()=>{
        try {
          await api('/api/work/invitation',{code:value,decision});
          input.value='';
          output.replaceChildren(node('p',decision==='accept'?'Invitation accepted.':'Invitation declined.'));
          await loadWorkspace();
        } catch(error){ output.replaceChildren(node('p',error.message)); }
      }));
      output.replaceChildren(node('p',contractor+' invited you to '+site+'.'),tools);
    } catch(error){ output.replaceChildren(node('p',error.message)); }
  };
}
if (real) {
  for (const id of ['role-field','worker-field','reset','overview','voice']) $(id).hidden=true;
  $('logout').hidden=false;
  $('logout').onclick=async()=>{
    try { await api('/api/auth/logout',{}); location.assign('/'); }
    catch(error){ show(error.message); }
  };
  $('relationship').onchange=openRelationship;
  api('/api/auth/me').then(async({user})=>{
    if (!user) return location.replace('/');
    account=user;
    $('locale').value=localStorage.getItem('shram-work-language') ?? account.locale;
    connectionPanel();
    await loadWorkspace();
  }).catch(error=>show(error.message));
} else {
  $('role').value=localStorage.getItem('shram-demo-role')==='contractor'?'contractor':'worker';
  $('locale').value=localStorage.getItem('shram-demo-language') ?? localStorage.getItem('shram-language') ?? 'en-IN';
  refresh();
}
