const numbers = new Map(Object.entries({
  zero:0, one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
  twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,
  ek:1,do:2,teen:3,char:4,paanch:5,chhe:6,saat:7,aath:8,nau:9,das:10,
  'एक':1,'दो':2,'तीन':3,'चार':4,'पाँच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10,
  'ग्यारह':11,'बारह':12,'पंद्रह':15,'बीस':20,'तीस':30,'चालीस':40,'पचास':50,'साठ':60,'डेढ़':1.5,
  'ఒకటి':1,'ఒక':1,'రెండు':2,'మూడు':3,'నాలుగు':4,'ఐదు':5,'ఆరు':6,'ఏడు':7,'ఎనిమిది':8,'తొమ్మిది':9,'పది':10,
  'పన్నెండు':12,'పదిహేను':15,'ఇరవై':20,'ముప్పై':30,'నలభై':40,'యాభై':50,'అరవై':60
}));
export function normalize(text) {
  const words = text.toLowerCase().replace(/[०-९]/g,x=>x.charCodeAt(0)-2406).replace(/[౦-౯]/g,x=>x.charCodeAt(0)-3174).replace(/(?<=\d),(?=\d)/g,'').replace(/half (?:an? )?hour/g,'30 minutes').replace(/\b(\d+(?:\.\d+)?)k\b/g,(_,n)=>String(Number(n)*1000)).replace(/[^\p{L}\p{M}\d.\s-]/gu,' ').split(/[\s-]+/);
  const result = [];
  for (let i=0;i<words.length;i++) {
    const value=numbers.get(words[i]);
    const scales={hundred:100,sau:100,'सौ':100,'వందలు':100,thousand:1000,hazaar:1000,'हजार':1000,'हज़ार':1000,'వేల':1000,'వేలు':1000,lakh:100000,'लाख':100000,'లక్షలు':100000};
    if(value===undefined && !(Object.hasOwn(scales,words[i+1]) && /^\d+(?:\.\d+)?$/.test(words[i]))){result.push(words[i]);continue;}
    let part=value ?? Number(words[i]), total=0;
    while(i+1<words.length){
      const next=words[i+1];
      if(Object.hasOwn(scales,next)){
        i++;
        part*=scales[next];
        if(scales[next]>=1000){total+=part;part=0;}
        if(words[i+1]==='and' && numbers.has(words[i+2])) i++;
      }else if(numbers.has(next) && (part===0 || part>=20 && part%10===0)){
        part+=numbers.get(words[++i]);
      }else break;
    }
    result.push(total+part);
  }
  return result.join(' ');
}
const meanings=[
  ['promised',/promis|वादा|హామీ/],
  ['owed',/need to (?:receive|pay)|have to pay|yet to (?:pay|receive)|should (?:get|receive|pay)|to be paid|\bow(?:e|ed|ing)\b|देना है|मिलना है|చెల్లించాలి|రావాలి/],
  ['earned',/earned|कमाए|సంపాదించ/],
  ['paid',/\bpaid\b|\bgave\b|दिए|दिये|दिया|ఇచ్చాను|చెల్లించాను/],
  ['received',/receiv(?:ed|ing)|got|मिले|मिला|అందాయి|అందింది|అందుకున్నాను|ఇచ్చారు/]
];
const duration=/(\d+(?:\.\d+)?)\s*(?:(regular|overtime|extra)\s+)?(hours?|hrs?|ghante?|घंट[ेा]|గంటలు|గంట|minutes?|mins?|मिनट|నిమిషాలు|నిమిషాల)/g;
function extractReport(text,t,context,person) {
  const {role,state}=context;
  const yesterday=/yesterday|कल|నిన్న/.test(t);
  const date=new Date(state.today+'T00:00:00Z');
  if(yesterday) date.setUTCDate(date.getUTCDate()-1);
  const day=date.toISOString().slice(0,10);
  const common={worker:person,date:day};
  const error=()=>({error:'Please clarify the hours, amount and whether the money was owed, paid or received.'});
  if (/tomorrow|last (?:week|month)|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|n['’]t|\b(?:not|never|unless|maybe|if|will|might|would)\b|नहीं|లేదు|\d{4}-\d{2}-\d{2}|-\d/.test(text.toLowerCase()) || yesterday && /today|आज|ఈరోజు/.test(t)) return error();
  const clauses=t.replace(/^\s*confirm (?:that )?(?=i received)/,'').replace(/out of(?: the)?/g,' and owed ').split(/\s+(?:and|but|और|लेकिन|కానీ|మరియు)\s+|\s+(?=నాకు|నేను అతనికి)|\s+(?=my contractor|i paid|i received)/);
  let minutes=0,breakMinutes=0,work=false,parsedBreak=false;
  const actions=[];
  for(const clause of clauses.filter(Boolean)){
    const spans=[...clause.matchAll(duration)];
    let remaining=clause;
    for(const match of spans){
      const count=Math.round(Number(match[1])*(/min|मिनट|నిమిష/.test(match[3])?1:60));
      const tail=clause.slice(match.index+match[0].length);
      if(/^\s*(?:(?:lunch|का|की)\s+)?(?:break|ब्रेक|విరామం)/.test(tail) || /(?:break|ब्रेक|విరామం)\s*(?:of|for)?\s*$/.test(clause.slice(0,match.index))) {breakMinutes+=count;parsedBreak=true;}
      else { minutes+=count;work=true; }
      remaining=remaining.replace(match[0],' ');
    }
    const amounts=[...remaining.matchAll(/\d+(?:\.\d+)?/g)];
    const meaning=meanings.find(([,pattern])=>pattern.test(remaining))?.[0];
    if(!meaning && !amounts.length && spans.length && !/paid|receive|owe|payment|rupees|रुपये|రూపాయలు/.test(remaining)) continue;
    if(!meaning || amounts.length!==1 || /\b(?:if|maybe|might|will|would)\b/.test(remaining)) return error();
    const amount=Math.round(Number(amounts[0][0])*100);
    const kind=/advance|अग्रिम|అడ్వాన్స్/.test(clause)?'advance':'settlement';
    if (role==='contractor' && meaning==='paid'){
      if(/paid me|gave me|he paid|she paid/.test(clause)) return error();
      const method=/upi/.test(clause)?'UPI':/cash|नकद|నగదు/.test(clause)?'Cash':'Unspecified';
      const receipts=(state.reports ?? []).filter(r=>r.worker===person && r.meaning==='received' && r.date===day && r.kind===kind && r.amount===amount && !r.paymentId);
      if(receipts.length){
        const r=receipts[0];
        if(receipts.length!==1 || r.candidates?.length || ['Rejected','Correction requested'].includes(r.status)) return {error:'Choose the receipt or a separate transaction in Payments.'};
        actions.push({...common,type:'reviewReceipt',id:r.id,version:r.versionNumber ?? 0,reply:'accept',paymentId:'new',candidates:[],amount,kind,method});
      } else actions.push({...common,type:'pay',amount,kind,method});
    } else if(role==='worker' && (meaning==='received'||meaning==='paid')){
      if(meaning==='paid' && !/paid me|contractor paid|ठेकेदार|ఇచ్చారు/.test(clause) && !/my contractor promised/.test(t)) return error();
      const method=/upi/.test(clause)?'UPI':/cash|नकद|నగదు/.test(clause)?'Cash':'Unspecified';
      const candidates=state.payments.filter(p=>p.worker===person && p.kind===kind && p.date===day && (method==='Unspecified' || !p.method || p.method==='Unspecified' || p.method===method));
      const exact=candidates.filter(p=>p.amount===amount || (p.resolution?.status==='Mutually resolved' && p.resolution.amount===amount));
      if(exact.length>1 || (!exact.length && candidates.length>1)) return {error:'Identify the payment in Payments using its date, type and reference, or report a separate receipt.'};
      const target=exact[0] ?? candidates[0];
      const report={...common,type:'financialReport',meaning:'received',kind,amount,method};
      if(!target) actions.push(report);
      else if(target.received===null) actions.push({...common,type:'paymentReply',id:target.id,version:target.versionNumber ?? 0,received:amount});
      else if((target.resolution?.status==='Mutually resolved'?target.resolution.amount:target.received)===amount &&
        (target.amount===target.received || target.resolution?.status==='Mutually resolved'))
        actions.push({...report,paymentId:target.id,paymentVersion:target.versionNumber ?? 0});
      else return {error:'Choose the existing payment to propose a correction, or report a separate receipt.'};
    } else if(['owed','earned','promised'].includes(meaning)){
      actions.push({...common,type:'financialReport',meaning,kind,amount});
    } else return error();
  }
  if(work) actions.unshift({...common,type:'claim',minutes,breakMinutes});
  if(!actions.length || breakMinutes>minutes || /break|ब्रेक|విరామం/.test(t) && !parsedBreak) return error();
  return {actions,action:actions.length===1?actions[0]:{type:'batch',worker:person,actions}};
}
export function intent(text, context) {
  const transcript = normalize(text);
  const { role, worker, state } = context;
  const aliases = { sas:['सास','సాస్'],raju:['राजू','రాజు'], ravi:['रवि','రవి'], suresh:['सुरेश','సురేష్'] };
  const words=' '+transcript.replaceAll('.',' ').trim()+' ';
  const named = state.people.filter(p => [p.name.toLowerCase(),...(aliases[p.name.toLowerCase()] ?? [])].some(name => words.includes(' '+name+' ')));
  const person = named[0]?.id ?? worker;
  const amounts = [...transcript.matchAll(/\d+(?:\.\d+)?/g)].map(x=>Number(x[0]));
  const hours = [...transcript.matchAll(/(\d+(?:\.\d+)?)\s*(?:(?:regular|extra|overtime)\s+)?(?:hours?|ghante?|घंट[ेा]|घण्टे|గంటలు|గంట)/g)];
  const action = (type, fields={}) => ({ action:{type,worker:person,...fields} });
  const stop = error => ({error});
  if (role==='worker' && named.some(p=>p.id!==worker)) return stop('Switch to that fictional worker before recording an action.');
  if (/^(yes|confirm|haan|हाँ|हां|అవును)[ .]*$/.test(transcript) && context.reviewing) return {confirm:true};
  if (/^(cancel|no|nahi|नहीं|కాదు)(?:\s|$)/.test(transcript) && context.reviewing) return {cancel:true};
  if (/repeat|again|phir se|फिर से|మళ్ళీ/.test(transcript)) return {repeat:true};
  if (/(?:read|review|hear|listen to|show)(?: the| my)? agreement|समझौता (?:सुनाओ|सुनाएँ|दिखाओ)|ఒప్పందం (?:చదవండి|చూపించండి)/.test(transcript)) return {query:'agreement',person};
  if (/mark.*present/.test(transcript) && role === 'contractor')
    return named.length && hours.length ? action('group',{workers:named.map(p=>p.id),minutes:Math.round(hours[0][1]*60),breakMinutes:0}) : stop('Say each worker’s name and the hours worked.');
  if (named.length > 1) return stop('Choose one worker for this command.');
  if(role==='contractor' && !named.length){
    const subject=/^(?:(?:today|yesterday) )?([a-z]+) worked/.exec(transcript.trim())?.[1];
    const recipient=/\b(?:paid|gave) ([a-z]+)\b/.exec(transcript)?.[1];
    if(subject && !['he','she','they','i','worker'].includes(subject) || recipient && !['him','her','them','only','an','a','the','wages'].includes(recipient))
      return stop('Choose the matching worker or clarify the name.');
  }
  if (/how many hours.*yesterday|कल.*कितने घंटे|నిన్న.*ఎన్ని గంట/.test(transcript)) return {query:'yesterday',person};
  if(/इस (?:हफ्ते|सप्ताह)|ఈ వారం/.test(transcript) && /कितन|कमाई|ఎంత|ఎన్ని/.test(transcript))return {query:'period',person,week:true};
  if(/विवाद.*(?:कौन|दिखा)|कौन.*विवाद|వివాద.*(?:ఏవి|చూపించ)/.test(transcript))return {query:'disputes',person};
  if (/outstanding wages|how much.*owe/.test(transcript)) return {query:'balance',person};
  if (/under dispute|claims.*dispute/.test(transcript)) return {query:'disputes',person};
  if(/attendance|work hours|हाजिरी|उपस्थिति|పని గంటలు|హాజరు/.test(transcript) && /accept|confirm|correction|स्वीकार|सुधार|అంగీకరించ|సవరించ/.test(transcript)){
    const affirmative=/^(?:please )?(?:accept|confirm|request a correction to)\b/.test(transcript) ||
      /(?:स्वीकार (?:करें|करो)|सुधार (?:माँगें|करें)|అంగీకరించండి|సవరించండి)[ .]*$/.test(transcript);
    if(!affirmative || /\b(?:not|never|if|maybe|except|unless|yesterday|tomorrow|last|next|and|but|or|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|और|మరియు|कल|నిన్న|नहीं|मत |వద్దు|లేదు|\d/.test(transcript) || /[?？]/.test(text))return stop('Choose the dated attendance claim in Work hours.');
    const rows=(state.records ?? []).filter(r=>r.worker===person && r.date===state.today && !r.claims[role] && !r.resolution && !['Rejected','Correction requested'].includes(r.status));
    if(rows.length!==1) return stop('Choose a pending attendance claim in Work hours.');
    const row=rows[0],correct=/correction|सुधार|సవరించ/.test(transcript);
    const claim=row.claims[role==='worker'?'contractor':'worker'];
    return action('claimReview',{id:row.id,date:row.date,version:row.versionNumber ?? 0,reply:correct?'correct':'accept',minutes:claim.minutes,breakMinutes:claim.breakMinutes,...(correct?{note:text}:{})});
  }
  const financial=meanings.some(([,pattern])=>pattern.test(transcript));
  const timed=/\d\s*(?:(?:regular|extra|overtime)\s+)?(?:hours?|hrs?|ghante?|घंट|గంట|minutes?|मिनट|నిమిష)/.test(transcript);
  if(!/how (?:much|many)|daily wage|hourly wage|agreement|resolve|resolution|request|need to work|approve|reject|clarification|मजदूरी.*घंट|రోజు కూలి/.test(transcript) &&
     (timed || (financial && /\d/.test(transcript)))) {
    if(/^\s*(?:did|has|have|can|should|is|was|क्या)\s/.test(transcript) || /[?？]/.test(text)) return stop('Please ask a balance question or clearly state the work or payment you want to report.');
    return extractReport(text,transcript,context,person);
  }
  if (/pending|balance|owe|earned|kitna|कितना|बकाया|బాకీ|ఎంత|this week|आज की कमाई|today.*earn|disputed records|disputes|deduct|when.*pay/.test(transcript)) {
    if (/when.*pay/.test(transcript)) return {query:'schedule',person};
    if (/deduct/.test(transcript)) return {query:'deductions',person};
    if (/disput|unresolved/.test(transcript)) return {query:'disputes',person};
    if (/who.*acknowledged/.test(transcript)) return {query:'acknowledgments',person};
    if (/this week|today|hours|overtime|advance/.test(transcript) && !/pending|balance|owe/.test(transcript)) return {query:'period',person,week:/this week/.test(transcript)};
    return {query:'balance',person,all:role==='contractor' && !named.length};
  }
  if (/everyone.*overtime/.test(transcript)) return {query:'overtime',person};
  if (/not acknowledged/.test(transcript)) return {query:'acknowledgments',person};
  if (/agree|sahmat|सहमत|स्वीकार|అంగీకరిస్తున్నాను|తిరస్కరిస్తున్నాను/.test(transcript) && role === 'worker') {
    const row = state.agreements.find(x=>x.worker===person && x.status==='Proposed');
    return row ? action('agreementReply',{id:row.id,reply:/nahi|नहीं|अस्वीकार|reject|disagree|తిరస్కరిస్తున్నాను/.test(transcript)?'reject':'accept'}) : stop('There is no pending agreement.');
  }
  if (/agreement|daily wage|मजदूरी.*घंट|రోజు కూలి/.test(transcript) && role === 'contractor') {
    const schedule = /\b(?:every\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|daily|weekly)\s*\.?$/.exec(transcript)?.[1];
    const rate = /(?:daily wage|hourly wage|मजदूरी|కూలి)(?:\s+is)?\s+(\d+(?:\.\d+)?)/.exec(transcript)?.[1];
    const overtime = /(?:overtime|ओवरटाइम|ఓవర్‌టైమ్)(?:\s+is)?\s+(\d+(?:\.\d+)?)/.exec(transcript)?.[1];
    if (rate === undefined || overtime === undefined || !hours.length || !schedule) return stop('Say the wage rate, regular hours, overtime rate and payment day.');
    return action('propose',{rate:Math.round(rate*100),regularMinutes:Math.round(hours[0][1]*60),overtimeRate:Math.round(overtime*100),schedule,basis:transcript.includes('hourly wage')?'hourly':'daily',effective:state.today});
  }
  if (/paid|payment|advance|अग्रिम|दिया|చెల్లించాను/.test(transcript) && role === 'contractor') {
    if (!amounts.length || !/cash|upi|नकद|నగదు/.test(transcript) || !/advance|settlement|wages|अग्रिम|मजदूरी|కూలి/.test(transcript))
      return stop('Say the amount, Cash or UPI, and whether this is an advance or a wage settlement.');
    return action('pay',{amount:Math.round(amounts[0]*100),method:/upi/.test(transcript)?'UPI':'Cash',kind:/advance|अग्रिम/.test(transcript)?'advance':'settlement',date:state.today});
  }
  if (/received|mila|मिले|मिला|అందాయి|అందింది|అందుకున్నాను/.test(transcript) && role === 'worker') {
    const pending = state.payments.filter(x=>x.worker===person && x.received===null);
    return pending.length === 1 && amounts.length ? action('paymentReply',{id:pending[0].id,received:Math.round(amounts[0]*100)}) : stop('Open the payment and enter the amount you received.');
  }
  if (/approve|reject|clarification/.test(transcript) && /overtime/.test(transcript) && role==='contractor') {
    const rows=state.overtime.filter(x=>x.worker===person && x.status==='Pending');
    return rows.length===1 ? action('overtimeReply',{id:rows[0].id,reply:/reject/.test(transcript)?'Rejected':/clarification/.test(transcript)?'Needs clarification':'Approved'}) : stop('Choose a pending overtime request.');
  }
  if (/need|request|extra|चाहिए|కావాలి/.test(transcript) && /overtime|extra|ओवरटाइम|అదనపు/.test(transcript) && role==='worker')
    return hours.length ? action('overtime',{minutes:Math.round(hours[0][1]*60)}) : stop('Say how many overtime hours you need.');
  if (/accept.*resolution|decline.*resolution/.test(transcript)) {
    const row=state.records.find(x=>x.worker===person && x.status==='Resolution proposed' && x.resolution.by!==role);
    return row ? action('resolutionReply',{id:row.resolution.id,date:row.date,reply:/decline/.test(transcript)?'decline':'accept'}) : stop('Choose a resolution proposal.');
  }
  if (hours.length) {
    const breakHours=hours.filter(x=>/break|ब्रेक|విరామం/.test(transcript.slice(Math.max(0,x.index-11),x.index)));
    const breakMinutes=Math.round(breakHours.reduce((sum,x)=>sum+Number(x[1]),0)*60);
    const minutes=Math.round(hours.reduce((sum,x)=>sum+Number(x[1]),0)*60);
    return action(/resolve|resolution/.test(transcript)?'resolution':'claim',{minutes,breakMinutes});
  }
  if (/private concern|निजी शिकायत/.test(transcript) && role==='worker') return action('concern',{note:text});
  if (/my statement|my account of/.test(transcript)) return action('statement',{note:text});
  for (const [event, pattern] of Object.entries({out:/check out|finished working|khatam|खत्म|పని అయిపోయింది/,resume:/resume|break is over|end (?:my |the )?break|wapas|वापस|తిరిగి/,break:/break|ब्रेक|विराम|విరామం/,in:/check in|aa gaya|आ गया|వచ్చాను/}))
    if (pattern.test(transcript) && role==='worker') return action('clock',{event});
  return stop('Try “I worked eight hours,” “check in,” or “how much money is pending?”');
}

export function captureFinal(mic,onText,onFinish,onError) {
  let finalText=null,finished=false;
  mic.interimResults=false;
  mic.continuous=false;
  mic.onresult=event=>{
    if(finalText!==null || finished) return;
    const results=Array.from(event.results).slice(event.resultIndex ?? 0).filter(x=>x.isFinal);
    if(!results.length)return;
    finalText=results.map(x=>x[0].transcript).join(' ').trim();
    mic.stop();
  };
  mic.onerror=()=>{if(!finished){finished=true;onError();}};
  mic.onend=()=>{
    mic.onresult=mic.onend=mic.onerror=mic.onstart=null;
    onFinish();
    if(!finished && finalText) {finished=true;onText(finalText);}
  };
}
export function speak(text,locale,done=()=>{}) {
  if (!globalThis.speechSynthesis) return false;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const voice = voices.find(x=>x.lang===locale) ?? voices.find(x=>x.lang.split('-')[0]===locale.split('-')[0]);
  if (!voice) return false;
  utterance.onend=utterance.onerror=done;
  utterance.lang=locale;
  if (voice) utterance.voice=voice;
  speechSynthesis.speak(utterance);
  return true;
}
