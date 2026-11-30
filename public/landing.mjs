const $=id=>document.getElementById(id);
const dictionaries={
  'hi-IN':{
    language:'भाषा',label:'काम और मज़दूरी',tagline:'हर घंटा मायने रखता है। हर रुपया मायने रखता है।',
    intro:'मज़दूरी तय करें, अपने काम के घंटे दर्ज करें और मिले भुगतान की पुष्टि करें। अपनी भाषा में बोलें या लिखें।',
    worker:'कामगार के रूप में पंजीकरण',contractor:'ठेकेदार के रूप में पंजीकरण',signin:'साइन इन करें',demo:'इंटरैक्टिव डेमो देखें',continue:'मेरा कार्यक्षेत्र खोलें',
    exampleLabel:'डेमो से उदाहरण',example:'दो रिकॉर्ड। एक साफ़ अंतर।',workerClaim:'कामगार का हिसाब',contractorClaim:'ठेकेदार का हिसाब',dispute:'विवादित मज़दूरी',
    demoNote:'खाता बनाए बिना राजू का काल्पनिक उदाहरण देखें।',name:'नाम',email:'ईमेल',password:'पासवर्ड',cancel:'रद्द करें'
  },
  'te-IN':{
    language:'భాష',label:'పని మరియు కూలి',tagline:'ప్రతి గంట ముఖ్యమే. ప్రతి రూపాయి ముఖ్యమే.',
    intro:'కూలి నిర్ణయించుకోండి, మీ పని గంటలను నమోదు చేసి చెల్లింపును నిర్ధారించండి. మీ భాషలో మాట్లాడండి లేదా టైప్ చేయండి.',
    worker:'కార్మికుడిగా నమోదు',contractor:'కాంట్రాక్టర్‌గా నమోదు',signin:'సైన్ ఇన్',demo:'ఇంటరాక్టివ్ డెమో చూడండి',continue:'నా కార్యస్థలాన్ని తెరవండి',
    exampleLabel:'డెమో ఉదాహరణ',example:'రెండు రికార్డులు. ఒక స్పష్టమైన తేడా.',workerClaim:'కార్మికుని లెక్క',contractorClaim:'కాంట్రాక్టర్ లెక్క',dispute:'వివాదంలో ఉన్న కూలి',
    demoNote:'ఖాతా తెరవకుండానే రాజు ఊహాత్మక ఉదాహరణను ప్రయత్నించండి.',name:'పేరు',email:'ఇమెయిల్',password:'పాస్‌వర్డ్',cancel:'రద్దు'
  }
};
const elements=[...document.querySelectorAll('[data-text]')];
const english=Object.fromEntries(elements.map(el=>[el.dataset.text,el.textContent]));
const language=$('language');
const setLanguage=()=>{
  document.documentElement.lang=language.value;
  localStorage.setItem('shram-language',language.value);
  const strings=dictionaries[language.value] ?? english;
  for(const el of elements) el.textContent=strings[el.dataset.text];
};
language.value=localStorage.getItem('shram-language') ?? 'en-IN';
if (!language.value) language.value='en-IN';
setLanguage();
language.addEventListener('change',setLanguage);
let role;
const form=$('auth-form');
function open(selectedRole,key){
  role=selectedRole;
  $('auth-title').textContent=$('auth-submit').textContent=(dictionaries[language.value] ?? english)[key];
  $('name-field').hidden=!role;
  form.elements.name.required=Boolean(role);
  form.elements.password.autocomplete=role?'new-password':'current-password';
  $('auth-status').textContent='';
  $('auth-dialog').showModal();
}
$('worker-register').onclick=()=>open('worker','worker');
$('contractor-register').onclick=()=>open('contractor','contractor');
$('signin').onclick=()=>open(null,'signin');
$('auth-cancel').onclick=()=>$('auth-dialog').close();
$('auth-dialog').addEventListener('close',()=>{form.elements.password.value='';});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  $('auth-submit').disabled=true;
  try {
    const data=Object.fromEntries(new FormData(form));
    const response=await fetch('/api/auth/'+(role?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,role,locale:language.value})});
    const result=await response.json();
    if (!response.ok) throw Error(result.error);
    location.assign('/workspace');
  } catch(error){ $('auth-status').textContent=error.message; }
  finally { $('auth-submit').disabled=false; }
});
fetch('/api/auth/me').then(r=>r.json()).then(({user})=>{if(user)$('continue').hidden=false;}).catch(()=>{});
