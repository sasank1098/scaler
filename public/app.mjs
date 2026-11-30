import { intent, speak, captureFinal } from './voice.mjs';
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
let processing=false, voiceReview=false, recognition=null, spokenGeneration=0, speaking=false;
const tr=(en,hi,te)=>locale()==='hi-IN'?hi:locale()==='te-IN'?te:en;
function stopMic(){
  const mic=recognition;
  recognition=null;
  if(mic){mic.onresult=mic.onerror=mic.onstart=mic.onend=null;mic.abort();for(const id of ['mic','voice-confirm'])$(id).setAttribute('aria-pressed','false');}
}
const voiceText={
  'en-IN':{title:'What would you like to do?',worker:'Try “How much money is pending?”',contractor:'Try “Worked eight hours today.”',input:'Or type a command…',send:'Send',listen:'Listening…',confirm:'Say confirm or cancel.',unavailable:'Microphone recognition is unavailable.',voice:'A matching voice is unavailable.',notice:'Your browser may send audio to its speech provider. ShramVaani does not store recordings.'},
  'hi-IN':{title:'आप क्या करना चाहते हैं?',worker:'कहें “कितना बकाया है?”',contractor:'कहें “आज आठ घंटे काम किया।”',input:'या लिखकर भेजें…',send:'भेजें',listen:'सुन रहे हैं…',confirm:'हाँ या नहीं कहें।',unavailable:'माइक्रोफ़ोन से पहचान उपलब्ध नहीं है।',voice:'इस भाषा की आवाज़ उपलब्ध नहीं है।',notice:'ब्राउज़र आवाज़ को अपनी पहचान सेवा तक भेज सकता है। श्रमवाणी रिकॉर्डिंग नहीं रखता।'},
  'te-IN':{title:'మీరు ఏమి చేయాలనుకుంటున్నారు?',worker:'“బాకీ ఎంత?” అని అడగండి.',contractor:'“ఈ రోజు ఎనిమిది గంటలు పని చేశారు” అని చెప్పండి.',input:'లేదా టైప్ చేయండి…',send:'పంపండి',listen:'వింటున్నాము…',confirm:'అవును లేదా కాదు అని చెప్పండి.',unavailable:'మైక్రోఫోన్ గుర్తింపు అందుబాటులో లేదు.',voice:'ఈ భాషకు సరైన స్వరం అందుబాటులో లేదు.',notice:'మీ బ్రౌజర్ ఆడియోను తన గుర్తింపు సేవకు పంపవచ్చు. శ్రమవాణి రికార్డింగ్‌లను నిల్వ చేయదు.'}
};
const voiceCopy=()=>voiceText[locale()] ?? voiceText['en-IN'];
function voiceLabels() {
  const t=voiceCopy();
  $('review').querySelector('h2').textContent=tr('Review before saving','दर्ज करने से पहले जाँचें','నమోదుకు ముందు సమీక్షించండి');
  $('voice-confirm').textContent=tr('Say confirm','बोलकर पुष्टि करें','మాటలతో నిర్ధారించండి');
  $('review').querySelector('[value=confirm]').textContent=tr('Confirm','पुष्टि करें','నిర్ధారించండి');
  $('review').querySelector('[value=cancel]').textContent=tr('Cancel','रद्द करें','రద్దు చేయండి');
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
    stopMic();
    const generation=++spokenGeneration;
    speaking=true;
    lastSpoken=text;
    if (!speak(text,locale(),()=>{if(generation===spokenGeneration)speaking=false;})){
      speaking=false;
      $('message').textContent += ' · '+voiceCopy().voice;
    }
  }
};
const person = id => state.people.find(x=>x.id===id)?.name ?? id;
const siteName = id => state.sites.find(x=>x.id===id)?.name ?? id;
const selected = rows => rows.filter(x=>x.worker===worker());
const mark = text => node('span',({
  'Awaiting contractor response':tr(text,'ठेकेदार की प्रतिक्रिया की प्रतीक्षा','కాంట్రాక్టర్ స్పందన కోసం వేచి ఉంది'),
  'Awaiting worker response':tr(text,'कामगार की प्रतिक्रिया की प्रतीक्षा','కార్మికుడి స్పందన కోసం వేచి ఉంది'),
  'Correction requested':tr(text,'सुधार का अनुरोध','సవరణ కోరారు'),Rejected:tr(text,'अस्वीकृत','తిరస్కరించారు'),
  Confirmed:tr(text,'दोनों ने पुष्टि की','ఇరువురూ నిర్ధారించారు'),Acknowledged:tr(text,'प्राप्ति की पुष्टि','రసీదు నిర్ధారించారు')
})[text] ?? text,'badge');
const offer = (type,fields,summary) => review({type,worker:worker(),...fields},summary);
function agreement(row) {
  const rate=money(row.rate), overtime=money(row.overtimeRate), period=row.regularMinutes/60;
  if (locale()==='hi-IN') return `${row.basis==='daily'?'रोज़ की':'प्रति घंटे की'} मज़दूरी ${rate}। नियमित काम ${period} घंटे। ओवरटाइम ${overtime} प्रति घंटा। भुगतान ${row.schedule}। लागू तारीख ${row.effective}।`;
  if (locale()==='te-IN') return `${row.basis==='daily'?'రోజు':'గంట'} కూలి ${rate}. సాధారణ పని ${period} గంటలు. అదనపు పనికి గంటకు ${overtime}. చెల్లింపు ${row.schedule}. అమలు తేదీ ${row.effective}.`;
  return `${rate} per ${row.basis==='daily'?'day':'hour'} · ${period} regular hours · ${overtime} per overtime hour · Payment ${row.schedule} · Effective ${row.effective}`;
}
function describe(a) {
  const name=person(a.worker);
  if(a.type==='batch') return a.actions.map(describe).join('\n');
  const waiting=tr('The other party will review this submission.','दूसरा पक्ष इस प्रविष्टि की समीक्षा करेगा।','అవతలి పక్షం ఈ నమోదును సమీక్షిస్తుంది.');
  const paymentLabel=id=>{const p=state.payments.find(x=>x.id===id);return p?paymentCaption(p):'';};
  if(a.type==='claimReview') return [a.reply==='accept'?tr('Accept reported hours','बताए गए घंटे स्वीकार करें','నివేదించిన గంటలు అంగీకరించండి'):a.reply==='correct'?tr('Request corrected hours','घंटों में सुधार माँगें','గంటల సవరణ కోరండి'):tr('Reject the hours','घंटे अस्वीकार करें','గంటలు తిరస్కరించండి'),a.date,hours(a.minutes),tr('Break','ब्रेक','విరామం')+' '+hours(a.breakMinutes),a.note].filter(Boolean).join(' · ');
  if(a.type==='reviewReceipt' || a.type==='linkKnownReceipt') return [a.reply==='reject'?'Reject receipt':a.reply==='correct'?'Request a receipt correction':a.paymentId==='new'?tr('Confirm a separate payment for this receipt','इस रसीद के लिए अलग भुगतान की पुष्टि करें','ఈ రసీదు కోసం వేరు చెల్లింపును నిర్ధారించండి'):tr('Link receipt to existing payment','रसीद को मौजूदा भुगतान से जोड़ें','రసీదును ఉన్న చెల్లింపుకు జోడించండి'),money(a.amount),a.date,a.paymentId!=='new' && paymentLabel(a.paymentId),a.note].filter(Boolean).join(' · ');
  if(a.type==='paymentReply') return [tr('Report receiving','मिली राशि दर्ज करें','అందుకున్న మొత్తాన్ని నమోదు చేయండి'),money(a.received),paymentLabel(a.id)].join(' · ');
  if(a.type==='raiseDispute'||a.type==='disputeReview') return [a.type==='raiseDispute'?'Share this dispute with your contractor':a.reply+' shared dispute',a.category,a.note,a.target && targetCaption(a.target),a.adjustment && (a.target.type==='payment'?money(a.adjustment.amount):hours(a.adjustment.minutes)+' including '+hours(a.adjustment.breakMinutes)+' break')].filter(Boolean).join(' · ');
  if(a.type==='reviseClaim')return 'Submit revised hours for review · '+a.date+' · '+hours(a.minutes)+' including '+hours(a.breakMinutes)+' break';
  if(a.type==='revisePayment'||a.type==='reviseReceipt')return 'Submit corrected details for review · '+[a.date,money(a.amount),a.kind,a.method].filter(Boolean).join(' · ');
  if(a.type==='paymentFeedback')return a.reply+' · '+paymentLabel(a.id)+' · '+a.note;
  if(a.type==='financialReport' && a.paymentId) return [tr('Link receipt to this acknowledged payment','इस पुष्टि किए गए भुगतान से रसीद जोड़ें','ఈ నిర్ధారిత చెల్లింపుకు రసీదును జోడించండి'),paymentLabel(a.paymentId)].join(' · ');
  if(a.type==='pay' && a.separateFrom?.length)return 'Declare a separate payment in addition to the existing receipt · '+money(a.amount)+' · '+a.date+' · '+a.method+' · '+a.kind;
  if(a.type==='financialReport'){
    const meaning={owed:tr('owed','बकाया','బాకీ'),earned:tr('earnings claimed','बताई गई कमाई','తెలిపిన సంపాదన'),promised:tr('promised','वादा','హామీ'),received:tr('receipt reported','मिली राशि','అందిన మొత్తం')}[a.meaning];
    return [name,a.date,meaning,money(a.amount),a.kind==='advance'?tr('advance','अग्रिम','అడ్వాన్స్'):'',a.meaning==='received'?waiting:''].join(' ');
  }
  if (locale()!=='en-IN') {
    const hi=locale()==='hi-IN';
    if(a.type==='propose') return agreement(a);
    if(a.type==='claim') return hi?`${name} के लिए ${a.minutes} मिनट काम और ${a.breakMinutes} मिनट का ब्रेक दर्ज करें?`:`${name} కోసం ${a.minutes} నిమిషాల పని, ${a.breakMinutes} నిమిషాల విరామం నమోదు చేయాలా?`;
    if(a.type==='paymentReply') return hi?`${money(a.received)} मिले, इसकी पुष्टि करें?`:`${money(a.received)} అందినట్లు నిర్ధారించాలా?`;
    if(a.type==='pay'){
      const method=a.method==='Unspecified'?tr('Unspecified','तरीका नहीं बताया','విధానం తెలపలేదు'):a.method==='Cash'?tr('Cash','नकद','నగదు'):a.method;
      return hi?`${name} का ${money(a.amount)} ${a.kind==='advance'?'अग्रिम':'मज़दूरी भुगतान'} दर्ज करें? ${method}।`:`${name} కోసం ${money(a.amount)} ${a.kind==='advance'?'ముందస్తు':'కూలి చెల్లింపు'} నమోదు చేయాలా? ${method}.`;
    }
    if(a.type==='agreementReply') return hi?`समझौता ${a.reply==='accept'?'स्वीकार':a.reply==='reject'?'अस्वीकार':'सुधार के लिए भेजें'} करें?`:`ఒప్పందాన్ని ${a.reply==='accept'?'అంగీకరించాలా':a.reply==='reject'?'తిరస్కరించాలా':'సవరణకు పంపాలా'}?`;
    if(a.type==='clock') return (hi?{in:'काम शुरू करें?',out:'काम समाप्त करें?',break:'ब्रेक शुरू करें?',resume:'ब्रेक खत्म करें?'}:{in:'పని మొదలు పెట్టాలా?',out:'పని ముగించాలా?',break:'విరామం ప్రారంభించాలా?',resume:'విరామం ముగించాలా?'})[a.event];
    if(a.type==='resolution')return tr('',`${a.minutes} मिनट और ${a.breakMinutes} मिनट ब्रेक का समाधान प्रस्तावित करें?`,`${a.minutes} నిమిషాలు, ${a.breakMinutes} నిమిషాల విరామంతో పరిష్కారం ప్రతిపాదించాలా?`);
    if(a.type==='resolutionReply') return a.reply==='accept'?tr('','समाधान स्वीकार करें?','పరిష్కారాన్ని అంగీకరించాలా?'):tr('','समाधान अस्वीकार करें?','పరిష్కారాన్ని తిరస్కరించాలా?');
    if(a.type==='overtime')return tr('',`${a.minutes} अतिरिक्त मिनट का अनुरोध करें?`,`${a.minutes} అదనపు నిమిషాలు కోరాలా?`);
    if(a.type==='overtimeReply')return ({Approved:tr('','ओवरटाइम स्वीकृत करें?','ఓవర్‌టైమ్ ఆమోదించాలా?'),Rejected:tr('','ओवरटाइम अस्वीकार करें?','ఓవర్‌టైమ్ తిరస్కరించాలా?'),'Needs clarification':tr('','स्पष्टीकरण माँगें?','వివరణ కోరాలా?')})[a.reply];
    if(a.type==='statement'||a.type==='concern')return tr('','अपना बयान दर्ज करें? ','మీ నివేదిక నమోదు చేయాలా? ')+a.note;
    if(a.type==='group')return tr('','काम के मिनट ','పని నిమిషాలు ')+a.minutes+' · '+a.workers.map(person).join(', ');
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
  if (saving || pending || (processing && !read)) return;
  voiceReview=read;
  pending={role:role(),relationship:relationship(),key:crypto.randomUUID(),confirmed:true,action};
  $('summary').textContent=summary;
  $('edit-command').hidden=!read;
  $('edit-command').textContent=tr('Edit command','निर्देश सुधारें','ఆదేశం సవరించండి');
  $('review-status').textContent='';
  $('review').returnValue='';
  if (!$('review').open) $('review').showModal();
  if (read) show(summary,true);
}
const editCommand=button('Edit command',()=>{
  $('review').close('cancel');
  $('transcript').focus();
  $('transcript').select();
});
editCommand.id='edit-command';
$('voice-confirm').before(editCommand);
$('review').addEventListener('close',async () => {
  if ($('review').returnValue!=='confirm' || !pending) { pending=null; return; }
  saving=true;
  $('content').inert=true;
  for(const el of document.querySelectorAll('[data-step]'))el.disabled=true;
  show(tr('Saving…','दर्ज कर रहे हैं…','నమోదు చేస్తున్నాము…'));
  const read=voiceReview;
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
    show(a.type==='reset'?'Demo reset.':tr('Saved.','दर्ज हो गया।','నమోదైంది.'),read);
  } catch(error) { show(read?localizedError(error.message):error.message,read); }
  finally { saving=false;$('content').inert=false;for(const el of document.querySelectorAll('[data-step]'))el.disabled=!state?.attendance[worker()]?.allowed.includes(el.dataset.step); }
});
function fields(title, specs, onSubmit) {
  const details=node('details');
  const form=node('form',undefined,'fields');
  details.append(node('summary',title),form);
  for (const [name,label,type,value,optional] of specs) {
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
    input.required=!optional;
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
const returned = row => ['Rejected','Correction requested'].includes(row.status);
const versionOf = row => row.versionNumber ?? 0;
function paymentCaption(p){
  const kind=p.kind==='advance'?tr('advance','अग्रिम','అడ్వాన్స్'):tr('settlement','मज़दूरी भुगतान','కూలి చెల్లింపు');
  return [p.date,money(p.amount),kind,p.method==='Cash'?tr('Cash','नकद','నగదు'):p.method==='Unspecified'?'':p.method,p.reference,'#'+p.id.slice(0,8)].filter(Boolean).join(' · ');
}
const collections={attendance:'records',payment:'payments',agreement:'agreements',overtime:'overtime'};
function targetCaption(target){
  const r=state[collections[target.type]].find(x=>x.id===target.id);
  if(!r)return 'Record unavailable';
  return target.type==='payment'?paymentCaption(r):[target.type,r.date ?? r.effective,r.version?'v'+r.version:'','#'+r.id.slice(0,8)].filter(Boolean).join(' · ');
}
function responseForms(container,type,data){
  for(const [reply,title] of [['reject','Reject'],['correct','Request correction']])
    container.append(fields(title,[['note','Explain your response','text']],a=>offer(type,{...data,...a,reply})));
}
function displayHistory(item,row){
  for(const e of row.history ?? []) {
    const prior=e.previous?.minutes!==undefined?'previous '+hours(e.previous.minutes)+' including '+hours(e.previous.breakMinutes)+' break':e.amount!==undefined?money(e.amount)+' on '+e.date:'';
    item.append(node('p',[e.role,e.action,e.note,prior].filter(Boolean).join(' · ')));
  }
}
function disputeForm(title,issue){
  const targets=[['general','General work issue']];
  for(const [type,key] of Object.entries(collections)) for(const row of selected(state[key]))
    targets.push([type+'/'+row.id,targetCaption({type,id:row.id})]);
  const form=fields(title,[...(!issue?[['category','Issue',['Incorrect working hours','Incorrect wages','Missing payment','Partial payment','Overtime disagreement','Work agreement disagreement','Other']]]:[]),
    ['record','Relevant record',targets,issue?.proposal.target?[issue.proposal.target.type,issue.proposal.target.id].join('/'):'general'],
    ['note','Reason and proposed resolution (visible to both parties)','text'],
    ['change','Effect on the linked record',[['none','Discussion only'],['attendance','Set agreed working hours'],['payment','Set agreed amount received']]],
    ['amount','Proposed rupees received','number','',true],['minutes','Proposed hours including breaks','number','',true],['breakMinutes','Proposed break minutes','number',0,true]],values=>{
    const [type,id]=values.record.split('/');
    const target=id?{type,id}:null;
    if(values.change!=='none' && (values.change!==type || (type==='payment'?!values.amount:!values.minutes)))return show('Select the corresponding record and enter the proposed amount or duration.');
    const adjustment=values.change==='none'?null:type==='payment'?{amount:Math.round(values.amount*100)}:{minutes:Math.round(values.minutes*60),breakMinutes:Number(values.breakMinutes)};
    offer(issue?'disputeReview':'raiseDispute',{...(issue?{id:issue.id,version:versionOf(issue),reply:'propose'}:{category:values.category}),target,adjustment,note:values.note});
  });
  const effect=form.querySelector('[name=change]');
  const toggle=()=>{for(const [key,type] of [['amount','payment'],['minutes','attendance'],['breakMinutes','attendance']])form.querySelector('[name='+key+']').parentElement.hidden=effect.value!==type;};
  effect.onchange=toggle;toggle();
  return form;
}
function sharedIssues(container,isWorker){
  if(isWorker)container.append(node('p','A shared dispute is visible to your contractor. Use Private concern for a note only you can read.'),disputeForm('Raise dispute'));
  for(const issue of selected(state.sharedDisputes)){
    const item=node('article'),p=issue.proposal;
    const terms=[p.target?targetCaption(p.target):'General work issue',p.adjustment?(p.target.type==='payment'?money(p.adjustment.amount)+' agreed receipt':hours(p.adjustment.minutes)+' including '+hours(p.adjustment.breakMinutes)+' break'):'Discussion only'].join(' · ');
    item.append(node('h3',issue.category),mark(issue.status),node('p',person(issue.worker)+' · '+issue.date+' · '+issue.reason),node('p','Proposal · '+p.note+' · '+terms));
    displayHistory(item,issue);
    if(issue.by!==role() && issue.status!=='Resolved'){
      const data={id:issue.id,version:versionOf(issue)};
      if(!returned(issue))item.append(button('Accept resolution',()=>offer('disputeReview',{...data,reply:'accept'},'Accept this shared resolution? '+p.note+' · '+terms)));
      item.append(disputeForm('Propose an alternative',issue));
      if(!returned(issue)) responseForms(item,'disputeReview',data);
    }
    container.append(item);
  }
}
function receiptItem(r,isWorker){
  const item=node('article');
  const base={id:r.id,version:versionOf(r),date:r.date,amount:r.amount};
  item.append(node('h3','Worker receipt · '+money(r.amount)),mark(r.status),node('p',[r.date,r.kind,r.reference].filter(Boolean).join(' · ')));
  displayHistory(item,r);
  if(r.paymentId)item.append(node('p','Linked payment · '+paymentCaption(state.payments.find(p=>p.id===r.paymentId))));
  else {
    const candidates=state.payments.filter(p=>r.candidates.includes(p.id));
    const acknowledged=candidates.filter(p=>(p.resolution?.status==='Mutually resolved'?p.resolution.amount:p.received===p.amount?p.received:null)===r.amount);
    for(const p of acknowledged)item.append(button('Link existing acknowledgment · '+paymentCaption(p),()=>offer('linkKnownReceipt',{...base,paymentId:p.id,paymentVersion:versionOf(p)})));
    if(!isWorker && !returned(r)){
      const options=[...(candidates.length?[['','Choose a transaction']]:[]),...acknowledged.map(p=>[p.id,'Already acknowledged · '+paymentCaption(p)]),...candidates.filter(p=>p.received===null && p.amount===r.amount && !returned(p)).map(p=>[p.id,paymentCaption(p)]),['new','A separate payment for this receipt']];
      item.append(fields('Confirm payment made',[['paymentId','Identify the transaction',options]],a=>offer('reviewReceipt',{...base,...a,reply:'accept',candidates:r.candidates,paymentVersion:versionOf(candidates.find(p=>p.id===a.paymentId) ?? {})})));
      if(candidates.length)item.append(node('p','Check the transaction before confirming a separate payment. For a different amount, request a correction.'));
      responseForms(item,'reviewReceipt',base);
    } else if(isWorker && returned(r))item.append(fields('Correct receipt',[['date','Date','date',r.date],['amount','Amount in rupees','number',r.amount/100],['kind','Type',['settlement','advance'],r.kind],['reference','Transaction reference (optional)','text',r.reference ?? '',true],['method','Method',['Unspecified','Cash','UPI'],r.method ?? 'Unspecified']],a=>offer('reviseReceipt',{...base,...a,amount:Math.round(a.amount*100)})));
  }
  return item;
}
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
  for (const [label,value] of [['Undisputed earnings',totals.earned],[isWorker?'Wages receivable':'Wages payable',totals.outstanding],['Disputed wages',totals.disputed]]) {
    const tile=node('div',undefined,'metric');
    tile.append(node('span',label),node('strong',money(value)));
    $('metrics').append(tile);
  }
  $('content').replaceChildren();
  const agreements=card('agreements','Work agreements');
  if(!selected(state.agreements).length) agreements.append(node('p',isWorker?'Your contractor has not proposed a work agreement yet. Review the terms here when the proposal arrives.':'No work agreement created yet.'));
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
  if (!isWorker) agreements.append(fields(selected(state.agreements).length?'Propose a new version':'Create work agreement',[
    ['rate','Rate in rupees','number',800],['basis','Rate type',['daily','hourly']],['regularMinutes','Regular hours','number',8],
    ['overtimeRate','Overtime rupees per hour','number',150],['schedule','Payment schedule','text','Saturday'],['effective','Effective date','date',state.today]
  ],a=>offer('propose',{...a,rate:Math.round(a.rate*100),regularMinutes:Math.round(a.regularMinutes*60),overtimeRate:Math.round(a.overtimeRate*100)})));
  const work=card('hours','Work hours');
  const clock=state.attendance[worker()];
  const time=value=>value?new Date(value).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}):'—';
  work.append(mark(({none:'Not checked in',in:'Working',resume:'Working',break:'On break',out:'Work completed'})[clock.phase]),
    node('p',`Check-in ${time(clock.checkIn)} · Breaks ${clock.breakMinutes} min · Check-out ${time(clock.checkOut)}`));
  if(!selected(state.records).length) work.append(node('p','No daily claims yet. Submit your hours once an agreement is active.'));
  if (isWorker) {
    const tools=node('div',undefined,'tools');
    for (const [caption,event] of [['Check in','in'],['Start break','break'],['End break','resume'],['Check out','out']])
    {
      const control=button(caption,()=>offer('clock',{event}));
      control.disabled=!clock.allowed.includes(event);
      control.dataset.step=event;
      tools.append(control);
    }
    work.append(tools);
  }
  for (const event of selected(state.clocks).slice(-6)) work.append(node('p',({in:'Check-in',out:'Check-out',break:'Break started',resume:'Break ended'})[event.event]+' · '+new Date(event.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})));
  work.append(fields('Submit independent hours',[dateField(),...claimFields()],a=>offer('claim',hoursInput(a))));
  for (const row of selected(state.records).slice().reverse()) {
    const item=node('article');
    item.append(node('h3',row.date),mark(row.status));
    for (const [side,claim] of Object.entries(row.claims)) item.append(node('p',`${side} · ${hours(claim.minutes-claim.breakMinutes)} net · ${hours(claim.breakMinutes)} break`));
    const own=row.claims[role()],claim=Object.values(row.claims)[0];
    const data={id:row.id,date:row.date,version:versionOf(row),minutes:claim.minutes,breakMinutes:claim.breakMinutes};
    displayHistory(item,row);
    if(!row.comparison && !row.resolution){
      if(!own){
        if(!returned(row)){
          item.append(button(tr('Accept hours','घंटे स्वीकार करें','పని గంటలను అంగీకరించండి'),()=>offer('claimReview',{...data,reply:'accept'})));
          responseForms(item,'claimReview',data);
        }
        item.append(fields('Report independent duration',claimFields(),a=>offer('claim',{date:row.date,...hoursInput(a)})));
      }else if(returned(row))item.append(fields('Correct reported hours',claimFields(),a=>offer('reviseClaim',{...data,...hoursInput(a)})));
    }
    work.append(item);
  }
  const disputes=card('disputes','Disputes');
  if(!selected(state.sharedDisputes).length && !selected(state.records).some(x=>x.comparison?.mismatch) && !selected(state.payments).some(x=>x.received!==null && x.received!==x.amount)) disputes.append(node('p','No discrepancies recorded.'));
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
  sharedIssues(disputes,isWorker);
  if (isWorker) {
    disputes.append(fields('Private concern',[['note','Concern visible in worker view','text']],a=>offer('concern',a)));
    for (const concern of selected(state.concerns)) disputes.append(node('p','Private · '+concern.note));
  }
  const payments=card('payments','Payments and advances');
  if(!selected(state.payments).length) payments.append(node('p','No payments or advances declared yet.'));
  for(const report of selected(state.reports)) payments.append(report.meaning==='received'?receiptItem(report,isWorker):node('p',report.role+' · '+describe({...report,type:'financialReport'})+' · Independent statement'));
  if (!isWorker) payments.append(fields('Record a payment',[dateField(),['amount','Amount in rupees','number'],['method','Method',['Cash','UPI']],['kind','Type',['settlement','advance']],['reference','Transaction reference (optional)','text','',true]],a=>{
    const amount=Math.round(a.amount*100);
    const separateFrom=selected(state.reports).filter(r=>r.meaning==='received' && !r.paymentId && r.amount===amount && r.date===a.date && r.kind===a.kind && (!a.reference || !r.reference || a.reference===r.reference)).map(r=>r.id);
    offer('pay',{...a,amount,separateFrom});
  }));
  for (const row of selected(state.payments).slice().reverse()) {
    const item=node('article');
    const status=row.resolution?.status ?? row.status ?? (row.received===null?'Awaiting worker response':row.received===row.amount?'Acknowledged':'Disputed');
    item.append(node('h3',`${money(row.amount)} · ${row.kind}`),mark(status),node('p',paymentCaption(row)));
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
    if (isWorker && row.received===null && !returned(row)) item.append(fields('Report receipt',[['received','Rupees received','number',row.amount/100]],a=>offer('paymentReply',{id:row.id,version:versionOf(row),received:Math.round(a.received*100)})));
    if(row.received===null){
      const data={id:row.id,version:versionOf(row)};
      if(isWorker && !returned(row))responseForms(item,'paymentFeedback',data);
      else if(!isWorker && returned(row))item.append(fields('Correct payment declaration',[['date','Date','date',row.date],['amount','Rupees','number',row.amount/100],['kind','Type',['settlement','advance'],row.kind],['method','Method',['Cash','UPI','Unspecified'],row.method]],a=>offer('revisePayment',{...data,...a,amount:Math.round(a.amount*100)})));
    }
    displayHistory(item,row);
    payments.append(item);
  }
  if(isWorker)payments.append(fields('Report a separate receipt',[dateField(),['amount','Rupees received','number'],['kind','Type',['settlement','advance']],['method','Method',['Unspecified','Cash','UPI']],['reference','Transaction reference (optional)','text','',true]],a=>offer('financialReport',{...a,amount:Math.round(a.amount*100),meaning:'received'})));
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
async function refresh(background=false) {
  const ticket=++loading;
  const id=worker();
  try {
    if (real && !relationship()) return;
    let result=await api(real?'/api/work/state?'+new URLSearchParams({relationship:relationship()}):'/api/state?'+new URLSearchParams({role:role(),worker:id}));
    if (!real && !result.people.some(x=>x.id===id))
      result=await api('/api/state?'+new URLSearchParams({role:role(),worker:'raju'}));
    if (ticket!==loading) return;
    if(background===true && (JSON.stringify(state)===JSON.stringify(result) || pending || saving || document.activeElement?.closest('#content form'))) return;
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
  if(query==='yesterday'){
    const d=new Date(state.today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);
    const row=state.records.find(x=>x.worker===id && x.date===d.toISOString().slice(0,10));
    return row?Object.entries(row.claims).map(([side,c])=>(side==='worker'?tr('Worker','कामगार','కార్మికుడు'):tr('Contractor','ठेकेदार','కాంట్రాక్టర్'))+' '+(c.minutes-c.breakMinutes)/60+tr(' hours',' घंटे',' గంటలు')).join(', '):tr('No hours reported yesterday.','कल के घंटे दर्ज नहीं हैं।','నిన్నటి గంటలు నమోదు కాలేదు.');
  }
  if (query==='agreement') {
    const terms=state.agreements.filter(x=>x.worker===id && (x.status==='Proposed' || x.status==='Active')).slice().reverse()[0];
    if (terms) return agreement(terms);
    return locale()==='hi-IN'?'कोई समझौता उपलब्ध नहीं है।':locale()==='te-IN'?'ఒప్పందం అందుబాటులో లేదు.':'No agreement is available.';
  }
  if (query==='schedule') return state.agreements.filter(x=>x.worker===id && x.status==='Active' && x.effective<=state.today).sort((a,b)=>b.effective.localeCompare(a.effective)||b.version-a.version)[0]?.schedule ?? tr('No active payment schedule.','भुगतान का समय अभी तय नहीं है।','చెల్లింపు షెడ్యూల్ ఇంకా లేదు.');
  if (query==='deductions') return tr('Acknowledged advances: ','प्राप्त अग्रिम: ','నిర్ధారించిన ముందస్తు: ')+money(totals.advances);
  if (query==='disputes') return state.records.filter(x=>x.status==='Open'||x.status==='Unresolved'||x.status==='Resolution proposed').map(x=>person(x.worker)+' '+x.date).join(', ') || tr('No unresolved work discrepancies.','काम का कोई खुला विवाद नहीं है।','పని గంటలపై పెండింగ్ వివాదాలు లేవు.');
  if (query==='acknowledgments') return state.payments.filter(x=>x.received===null).map(x=>person(x.worker)+' '+money(x.amount)).join(', ') || tr('No pending payment acknowledgments.','भुगतान की पुष्टि लंबित नहीं है।','పెండింగ్ చెల్లింపు నిర్ధారణలు లేవు.');
  if (query==='overtime') return state.records.filter(x=>x.comparison?.worker.overtimeMinutes||x.comparison?.contractor.overtimeMinutes).map(x=>person(x.worker)+' '+x.date).join(', ') || tr('No comparable overtime claims.','तुलना के लिए ओवरटाइम रिकॉर्ड नहीं हैं।','పోల్చడానికి అదనపు పని రికార్డులు లేవు.');
  if (query==='period') {
    const p=state.periods[id][question.week?'week':'today'];
    if(locale()==='hi-IN') return `${question.week?'इस हफ्ते':'आज'} की निर्विवाद कमाई ${money(p.earned)}। पुष्टि किए गए काम के घंटे ${p.minutes/60}।`;
    if(locale()==='te-IN') return `${question.week?'ఈ వారం':'ఈ రోజు'} వివాదం లేని సంపాదన ${money(p.earned)}. నిర్ధారించిన పని గంటలు ${p.minutes/60}.`;
    return `${question.week?'This week':'Today'} · ${money(p.earned)} undisputed earnings · ${hours(p.minutes)} confirmed work · ${hours(p.overtime)} confirmed overtime · ${money(p.advances)} acknowledged advances.`;
  }
  const amount=money(question.all?Object.values(state.balances).reduce((n,x)=>n+x.outstanding,0):totals.outstanding);
  if (locale()==='hi-IN') return `बकाया राशि ${amount} है। विवादित मज़दूरी ${money(totals.disputed)} है।`;
  if (locale()==='te-IN') return `బాకీ మొత్తం ${amount}. వివాదంలో ఉన్న కూలి ${money(totals.disputed)}.`;
  return `Outstanding balance ${amount}. Disputed wages ${money(totals.disputed)}. Acknowledged advances ${money(totals.advances)}.`;
}
function localizedError(message){
  const item=/Item (\d+)/.exec(message)?.[1];
  const prefix=item?tr('Item ','भाग ','అంశం ')+item+' · ':'';
  if(/active agreement/i.test(message)) return prefix+tr('An accepted agreement must cover this work date.','काम की तारीख के लिए स्वीकृत समझौता चाहिए।','ఈ పని తేదీకి ఆమోదించిన ఒప్పందం అవసరం.');
  if(/already recorded/.test(message)) return prefix+tr('Your hours are already recorded. Use the dispute or correction workflow.','आपके घंटे पहले दर्ज हैं। सुधार का अनुरोध करें।','మీ గంటలు ఇప్పటికే నమోదయ్యాయి. సవరణ కోరండి.');
  return prefix+tr(message,'कार्रवाई पूरी नहीं हुई। तारीख, घंटे, राशि और भुगतान की स्थिति जाँचें।','చర్య పూర్తి కాలేదు. తేదీ, గంటలు, మొత్తం, చెల్లింపు స్థితిని తనిఖీ చేయండి.');
}
async function command(text) {
  if (!state || processing || pending || saving) return;
  const scope=relationship(),identity=worker(),side=role();
  const result=intent(text,{role:role(),worker:worker(),state,reviewing:!!pending});
  if (result.confirm||result.cancel) $('review').close(result.confirm?'confirm':'cancel');
  else if (result.repeat && lastSpoken) show(lastSpoken,true);
  else if (result.action) {
    const a=result.action;
    if(a.type==='clock' && !state.attendance[a.worker]?.allowed.includes(a.event)){
      const phase=state.attendance[a.worker]?.phase;
      return show(phase==='break'?tr('End your current break first.','पहले अपना ब्रेक खत्म करें।','ముందుగా విరామం ముగించండి.'):
        phase==='none'?tr('Check in first.','पहले चेक इन करें।','ముందుగా చెక్ ఇన్ చేయండి.'):
        phase==='out'?tr('Today’s session is complete.','आज का काम पूरा है।','నేటి పని పూర్తయింది.'):tr('You are working. Start a break or check out.','ब्रेक शुरू करें या चेक आउट करें।','విరామం ప్రారంభించండి లేదా చెక్ అవుట్ చేయండి.'),true);
    }
    processing=true;
    try {
      await api(real?'/api/work/preview':'/api/preview',{relationship:scope,role:side,key:crypto.randomUUID(),action:a});
      if(scope!==relationship() || identity!==worker() || side!==role())return;
      const rows=a.actions ?? [a];
      const approval=rows.some(p=>p.type==='claim' || p.type==='pay' || p.type==='financialReport' && p.meaning==='received' && !p.paymentId)?tr('The counterparty must review the submitted record.','प्रविष्टि की समीक्षा दूसरे पक्ष को करनी होगी।','నమోదును అవతలి పక్షం సమీక్షించాలి.')+'\n':'';
      const summary=rows.map(part=>[person(part.worker),siteName(state.people.find(p=>p.id===part.worker)?.site),part.date ?? state.today,describe(part)].join(' · ')).join('\n')+'\n'+approval+voiceCopy().confirm;
      review(a,summary,true);
    } catch(error){show(localizedError(error.message),true);}
    finally{processing=false;}
  }
  else if (result.query) show(respond(result),true);
  else if(/(?:payment|receipt).*Payments|existing payment|Identify the payment/.test(result.error ?? ''))show(tr(result.error,'भुगतान सूची में सही लेनदेन चुनें या अलग रसीद दर्ज करें।','చెల్లింపుల జాబితాలో సరైన లావాదేవీ ఎంచుకోండి లేదా వేరే రసీదు నమోదు చేయండి.'),true);
  else if(/attendance claim in Work hours/.test(result.error ?? ''))show(tr(result.error,'काम के घंटे खोलें और तारीख वाली प्रविष्टि चुनें।','పని గంటల్లో తేదీ ఉన్న నమోదును ఎంచుకోండి.'),true);
  else show(tr(result.error ?? 'There is no previous response to repeat.','कृपया घंटे, राशि और यह बताएं कि पैसा मिला, दिया या बकाया है।','గంటలు, మొత్తం, డబ్బు అందిందా, ఇచ్చారా లేదా బాకీ ఉందా చెప్పండి.'),true);
}
$('voice-form').addEventListener('submit',event=>{event.preventDefault();command($('transcript').value);});
function listen(control) {
  if(recognition || processing || saving)return;
  const Recognition=window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const reviewing=control.id==='voice-confirm';
  const status=text=>reviewing?$('review-status').textContent=text:show(text);
  if (!Recognition) return status(voiceCopy().unavailable);
  if(speaking && globalThis.speechSynthesis?.speaking) return status(tr('Listen to the response, then start the microphone.','उत्तर सुनने के बाद माइक्रोफ़ोन चालू करें।','సమాధానం విన్న తర్వాత మైక్రోఫోన్ ప్రారంభించండి.'));
  globalThis.speechSynthesis?.cancel();
  spokenGeneration++;speaking=false;
  const mic=new Recognition();
  recognition=mic;
  mic.lang=locale();
  mic.onstart=()=>{ control.setAttribute('aria-pressed','true'); status(voiceCopy().listen); };
  captureFinal(mic,text=>{
    if (reviewing) {
      const result=intent(text,{role:role(),worker:worker(),state,reviewing:true});
      if (result.confirm||result.cancel) $('review').close(result.confirm?'confirm':'cancel');
      else status(voiceCopy().confirm);
    } else {
      $('transcript').value=text;
      command(text);
    }
  },()=>{if(recognition===mic)recognition=null;control.setAttribute('aria-pressed','false');},()=>status(voiceCopy().unavailable));
  try { mic.start(); } catch { recognition=null;status(voiceCopy().unavailable); }
}
for (const id of ['mic','voice-confirm']) $(id).addEventListener('click',()=>listen($(id)));
$('role').addEventListener('change',()=>{localStorage.setItem('shram-demo-role',role());refresh();});
$('worker').addEventListener('change',()=>{localStorage.setItem('shram-demo-worker',worker());refresh();});
$('locale').addEventListener('change',()=>{
  stopMic();globalThis.speechSynthesis?.cancel();lastSpoken='';
  if(real) api('/api/work/language',{locale:locale()}).catch(error=>show(error.message));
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
  stopMic();globalThis.speechSynthesis?.cancel();lastSpoken='';
  state=null;
  show(relationship()?'Loading work records…':'');
  $('content').replaceChildren();
  $('metrics').replaceChildren();
  for (const id of ['overview','voice']) $(id).hidden=!relationship();
  if (relationship()) localStorage.setItem('shram-relationship-'+account.id,relationship());
  return refresh().then(()=>{if($('message').textContent==='Loading work records…')show('');});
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
    $('locale').value=account.locale;
    connectionPanel();
    await loadWorkspace();
  }).catch(error=>show(error.message));
} else {
  $('role').value=localStorage.getItem('shram-demo-role')==='contractor'?'contractor':'worker';
  $('locale').value=localStorage.getItem('shram-demo-language') ?? localStorage.getItem('shram-language') ?? 'en-IN';
  refresh();
}
let syncing=false;
async function sync(){
  if(!real || !account || document.hidden || pending || processing || saving || syncing)return;
  syncing=true;
  try{
    const data=await api('/api/work');
    const ids=data.relationships.map(x=>x.id).join();
    if(ids!==Array.from($('relationship').options,x=>x.value).join()) await loadWorkspace();
    else await refresh(true);
  }catch(error){show(error.message);}
  finally{syncing=false;}
}
window.addEventListener('focus',sync);
window.addEventListener('hashchange',sync);
document.addEventListener('visibilitychange',sync);
setInterval(sync,3500);
