const numbers = new Map(Object.entries({
  zero:0, one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
  twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,
  ek:1,do:2,teen:3,char:4,paanch:5,chhe:6,saat:7,aath:8,nau:9,das:10,
  'एक':1,'दो':2,'तीन':3,'चार':4,'पाँच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10,
  'ఒకటి':1,'రెండు':2,'మూడు':3,'నాలుగు':4,'ఐదు':5,'ఆరు':6,'ఏడు':7,'ఎనిమిది':8,'తొమ్మిది':9,'పది':10
}));
export function normalize(text) {
  const words = text.toLowerCase().replace(/[०-९]/g,x=>x.charCodeAt(0)-2406).replace(/[౦-౯]/g,x=>x.charCodeAt(0)-3174).replace(/(?<=\d),(?=\d)/g,'').replace(/[^\p{L}\p{M}\d.\s-]/gu,' ').split(/[\s-]+/);
  const result = [];
  for (let i=0;i<words.length;i++) {
    let n = numbers.get(words[i]);
    if (n === undefined) { result.push(words[i]); continue; }
    if (['hundred','sau','सौ','వందలు','thousand','hazaar','हज़ार','వేలు'].includes(words[i+1])) {
      n *= ['hundred','sau','सौ','వందలు'].includes(words[++i]) ? 100 : 1000;
      if (words[i+1] === 'and' && numbers.has(words[i+2])) i++;
      if (numbers.has(words[i+1])) n += numbers.get(words[++i]);
    }
    if (n >= 20 && n % 10 === 0 && numbers.has(words[i+1]) && numbers.get(words[i+1]) < 10) n += numbers.get(words[++i]);
    result.push(n);
  }
  return result.join(' ');
}
export function intent(text, context) {
  const transcript = normalize(text);
  const { role, worker, state } = context;
  const aliases = { raju:['राजू','రాజు'], ravi:['रवि','రవి'], suresh:['सुरेश','సురేష్'] };
  const tokens = transcript.split(/[\s.]+/);
  const named = state.people.filter(p => [p.name.toLowerCase(),...(aliases[p.id] ?? [])].some(name => tokens.includes(name)));
  const person = named[0]?.id ?? worker;
  const amounts = [...transcript.matchAll(/\d+(?:\.\d+)?/g)].map(x=>Number(x[0]));
  const hours = [...transcript.matchAll(/(\d+(?:\.\d+)?)\s*(?:(?:regular|extra|overtime)\s+)?(?:hours?|ghante?|घंट[ेा]|घण्टे|గంటలు|గంట)/g)];
  const action = (type, fields={}) => ({ action:{type,worker:person,...fields} });
  const stop = error => ({error});
  if (role==='worker' && named.some(p=>p.id!==worker)) return stop('Switch to that fictional worker before recording an action.');
  if (/^(yes|confirm|haan|हाँ|అవును)(?:\s|$)/.test(transcript) && context.reviewing) return {confirm:true};
  if (/^(cancel|no|nahi|नहीं|కాదు)(?:\s|$)/.test(transcript) && context.reviewing) return {cancel:true};
  if (/repeat|again|phir se|फिर से|మళ్ళీ/.test(transcript)) return {repeat:true};
  if (/(?:read|review|hear|listen to|show)(?: the| my)? agreement|समझौता (?:सुनाओ|सुनाएँ|दिखाओ)|ఒప్పందం (?:చదవండి|చూపించండి)/.test(transcript)) return {query:'agreement',person};
  if (/mark.*present/.test(transcript) && role === 'contractor')
    return named.length && hours.length ? action('group',{workers:named.map(p=>p.id),minutes:Math.round(hours[0][1]*60),breakMinutes:0}) : stop('Say each worker’s name and the hours worked.');
  if (named.length > 1) return stop('Choose one worker for this command.');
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
  for (const [event, pattern] of Object.entries({out:/check out|khatam|खत्म|పని అయిపోయింది/,resume:/resume|wapas|वापस|తిరిగి/,break:/break|ब्रेक|विराम|విరామం/,in:/check in|aa gaya|आ गया|వచ్చాను/}))
    if (pattern.test(transcript) && role==='worker') return action('clock',{event});
  return stop('Try “I worked eight hours,” “check in,” or “how much money is pending?”');
}

export function speak(text,locale) {
  if (!globalThis.speechSynthesis) return false;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const voice = voices.find(x=>x.lang===locale) ?? voices.find(x=>x.lang.split('-')[0]===locale.split('-')[0]);
  if (locale!=='en-IN' && !voice) return false;
  utterance.lang=locale;
  if (voice) utterance.voice=voice;
  speechSynthesis.speak(utterance);
  return true;
}
