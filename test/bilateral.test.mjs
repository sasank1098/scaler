import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,today,mutate,view,balance} from '../domain.mjs';
import {intent} from '../public/voice.mjs';

function fixture(){
  const s=seed(),worker='raju',date=today();
  s.records=[];s.payments=[];
  const act=(role,type,fields={})=>mutate(s,role,{worker,date,type,...fields});
  const read=role=>view(s,role,worker);
  const say=(role,text)=>{
    const {action,error}=intent(text,{worker,role,state:read(role)});
    assert.ok(action,error);
    mutate(s,role,action);
    return action;
  };
  return {s,worker,date,act,read,say};
}
for(const [speaker,reviewer,command] of [
  ['worker','contractor','I worked eight hours and received 900 rupees'],
  ['contractor','worker','Raju worked eight hours and I paid him nine hundred rupees']
])test(speaker+' compound submission stays pending until the counterparty accepts each record',()=>{
  const {s,read,say,act}=fixture();
  const batch=say(speaker,command);
  assert.equal(batch.actions.length,2);
  assert.equal(read(reviewer).balances.raju.paid,0);
  const [row]=read(reviewer).records;
  assert.equal(row.status,'Awaiting '+reviewer+' response');
  const args={id:row.id,version:0,reply:'accept'};
  assert.throws(()=>act(speaker,'claimReview',args),/counterparty/);
  say(reviewer,'Accept the reported attendance for today');
  assert.equal(s.records[0].claims[reviewer].accepted,true);
  assert.equal(read(speaker).balances.raju.earned,80000);
  assert.throws(()=>act(reviewer,'claimReview',args));
  if(speaker==='worker'){
    const [r]=read(reviewer).reports;
    const reply={id:r.id,version:0,reply:'accept',paymentId:'new',candidates:[]};
    assert.throws(()=>act(speaker,'reviewReceipt',reply));
    act(reviewer,'reviewReceipt',reply);
    assert.throws(()=>act(reviewer,'reviewReceipt',reply));
    assert.equal(read(speaker).reports[0].paymentId,s.payments[0].id);
  } else say('worker','Confirm that I received 900 rupees');
  assert.equal(s.payments.length,1);
  assert.equal(read(speaker).balances.raju.paid,90000);
});
test('legacy private concern and shared dispute rejection, alternative and linked settlement',()=>{
  const {s,act,read}=fixture();
  act('worker','concern',{note:'Only the worker can read this'});
  act('worker','claim',{minutes:600,breakMinutes:0});
  act('contractor','claim',{minutes:480,breakMinutes:0});
  assert.equal(read('worker').balances.raju.disputed,30000);
  const target={type:'attendance',id:s.records[0].id};
  const data={category:'Incorrect wages',target,note:'Please include my overtime',adjustment:{minutes:600,breakMinutes:0}};
  act('worker','raiseDispute',data);
  const [d]=read('contractor').sharedDisputes;
  assert.equal(d.status,'Awaiting contractor response');
  assert.equal(d.reason,data.note);
  assert.equal(JSON.stringify(read('contractor')).includes('Only the worker'),false);
  assert.equal(read('worker').concerns.length,1);
  assert.throws(()=>act('worker','disputeReview',{id:d.id,version:0,reply:'accept'}));
  assert.throws(()=>act('contractor','disputeReview',{id:d.id,version:0,reply:'reject',note:''}));
  act('contractor','disputeReview',{id:d.id,version:0,reply:'reject',note:'Check the break duration'});
  assert.equal(read('worker').sharedDisputes[0].status,'Rejected');
  act('worker','disputeReview',{id:d.id,version:1,reply:'propose',...data,note:'We took a 30-minute break',adjustment:{minutes:600,breakMinutes:30}});
  act('contractor','disputeReview',{id:d.id,version:2,reply:'accept'});
  assert.equal(read('worker').sharedDisputes[0].status,'Resolved');
  assert.equal(read('contractor').balances.raju.earned,102500);
  assert.equal(read('worker').balances.raju.disputed,0);
  assert.equal(s.records[0].claims.worker.minutes,600);
  assert.equal(s.records[0].claims.contractor.minutes,480);
});
test('returned hours preserve history and independent disagreement remains actionable',()=>{
  const {act,s,read,say}=fixture();
  say('contractor','Raju worked eight hours');
  const id=s.records[0].id;
  say('worker',"Request a correction to today's work hours");
  assert.equal(s.records[0].status,'Correction requested');
  const revised={id,version:1,minutes:540,breakMinutes:30};
  act('contractor','reviseClaim',revised);
  assert.equal(s.records[0].history.at(-1).previous.minutes,480);
  assert.throws(()=>act('worker','claimReview',{id,version:0,reply:'accept'}));
  act('worker','claim',{minutes:600,breakMinutes:0});
  assert.ok(read('contractor').records[0].comparison.mismatch);
});
test('existing acknowledged receipt can be explicitly linked once without resettlement; same-value payments remain distinct',()=>{
  const {act,s,read,say,worker,date}=fixture();
  const pay={amount:90000,kind:'settlement',method:'Cash'};
  act('contractor','pay',{...pay,reference:'transaction-one'});
  act('worker','paymentReply',{id:s.payments[0].id,received:90000});
  say('worker','I received 900 rupees');
  assert.equal(s.reports[0].paymentId,s.payments[0].id);
  assert.equal(s.payments.length,1);
  assert.equal(read('contractor').balances.raju.paid,90000);
  act('contractor','pay',{...pay,reference:'transaction-two'});
  assert.equal(s.payments.length,2);
  assert.ok(intent('I received 900 rupees',{worker,role:'worker',state:read('worker')}).error);
  act('worker','paymentReply',{id:s.payments[1].id,received:90000});
  assert.equal(read('worker').balances.raju.paid,180000);
  const legacy={id:'legacy',role:'worker',worker,date,amount:90000,kind:'settlement',meaning:'received',reference:'transaction-one'};
  s.reports.push(legacy);
  assert.deepEqual(read('contractor').reports.at(-1).candidates,[s.payments[0].id]);
  act('worker','linkKnownReceipt',{id:legacy.id,version:0,paymentId:s.payments[0].id,paymentVersion:1});
  assert.equal(s.payments.length,2);
  assert.throws(()=>act('contractor','pay',{...pay,reference:'transaction-one'}));
});
test('receipt and declaration correction requests preserve dates and original amounts',()=>{
  const {act,s,date,read,say}=fixture();
  say('worker','I received an advance of 900 rupees');
  const r=s.reports[0];
  const old={amount:r.amount,date:r.date,kind:r.kind};
  act('contractor','reviewReceipt',{id:r.id,version:0,reply:'correct',note:'Please check the amount'});
  assert.equal(read('worker').reports[0].status,'Correction requested');
  act('worker','reviseReceipt',{id:r.id,version:1,date,amount:70000,kind:'advance'});
  assert.equal(r.history.at(-1).amount,old.amount);
  say('contractor','I gave Raju an advance of 700 rupees');
  assert.equal(read('worker').balances.raju.advances,70000);
  act('contractor','pay',{date,amount:80000,method:'Cash',kind:'settlement'});
  const p=s.payments.at(-1);
  act('worker','paymentFeedback',{id:p.id,version:0,reply:'reject',note:'Wrong payment date'});
  assert.equal(read('contractor').payments.at(-1).status,'Rejected');
  act('contractor','revisePayment',{id:p.id,version:1,date,amount:60000,method:'UPI',kind:'settlement'});
  say('worker','I received only 500 rupees');
  assert.equal(p.status,'Disputed');
  assert.equal(balance([],s.payments).paid,120000);
});
test('linked payment resolution is bilateral, guards stale proposals and preserves declarations',()=>{
  const {s,act,read}=fixture();
  act('contractor','pay',{amount:90000,kind:'settlement',method:'Cash'});
  const p=s.payments[0],target={type:'payment',id:p.id};
  const data={category:'Partial payment',note:'Only 700 received',target,adjustment:{amount:70000}};
  act('worker','raiseDispute',data);
  const d=s.sharedDisputes[0];
  act('worker','paymentReply',{id:p.id,received:70000});
  assert.throws(()=>act('contractor','disputeReview',{id:d.id,version:0,reply:'accept'}),/changed/);
  act('contractor','disputeReview',{...data,id:d.id,version:0,reply:'propose',note:'Agree to 700 received'});
  act('worker','disputeReview',{id:d.id,version:1,reply:'accept'});
  assert.equal(read('contractor').balances.raju.paid,70000);
  assert.equal(p.amount,90000);
});

for(const [report,approval] of [
  ['मैंने आज आठ घंटे काम किया और मुझे नौ सौ रुपये मिले।','आज की हाजिरी स्वीकार करें'],
  ['నేను ఈరోజు ఎనిమిది గంటలు పని చేశాను, నాకు తొమ్మిది వందలు రూపాయలు ఇచ్చారు.','ఈరోజు హాజరు అంగీకరించండి']
])test('localized compound claim and counterparty approval: '+approval,()=>{
  const {say,act,s,read}=fixture();
  say('worker',report);
  assert.equal(read('contractor').balances.raju.paid,0);
  say('contractor',approval);
  const r=read('contractor').reports[0];
  act('contractor','reviewReceipt',{id:r.id,version:0,reply:'accept',paymentId:'new',candidates:r.candidates});
  assert.equal(s.records[0].status,'Confirmed');
  assert.equal(read('worker').balances.raju.paid,90000);
});
test('ambiguous, negative and differently dated approval commands ask for a record',()=>{
  const {say,read}=fixture();
  say('worker','I worked eight hours');
  for(const text of ["Don't accept the attendance","Accept the attendance for Monday","Should I accept today's attendance?","Accept my attendance and pay 900 rupees"])
    assert.ok(intent(text,{role:'contractor',worker:'raju',state:read('contractor')}).error);
});

test('new agreement versions, overtime decisions and disputed attendance retain their preceding records',()=>{
  const {s,act,read,date}=fixture();
  const terms={rate:90000,regularMinutes:480,overtimeRate:15000,schedule:'Weekly',basis:'daily',effective:date};
  act('contractor','propose',terms);
  act('worker','agreementReply',{id:s.agreements.at(-1).id,reply:'correct',note:'Payment on Saturday'});
  act('contractor','propose',{...terms,schedule:'Saturday'});
  act('worker','agreementReply',{id:s.agreements.at(-1).id,reply:'accept'});
  const versions=read('contractor').agreements.filter(a=>a.worker==='raju');
  assert.deepEqual(versions.map(a=>[a.version,a.status]),[[1,'Active'],[2,'Correction requested'],[3,'Active']]);
  act('worker','overtime',{minutes:120});
  act('contractor','overtimeReply',{id:s.overtime.at(-1).id,reply:'Approved'});
  assert.equal(read('worker').overtime.at(-1).status,'Approved');
  act('worker','claim',{minutes:600,breakMinutes:0});
  const row=s.records[0];
  act('contractor','claimReview',{id:row.id,version:0,reply:'reject',note:'Please check overtime hours'});
  assert.equal(read('worker').records[0].status,'Rejected');
  assert.equal(row.claims.worker.minutes,600);
  act('contractor','claim',{minutes:480,breakMinutes:0});
  assert.equal(read('worker').records[0].comparison.disputed,30000);
  assert.equal(row.terms.version,3);
});
