import test from 'node:test';
import assert from 'node:assert/strict';
import {intent,normalize,captureFinal,speak} from '../public/voice.mjs';
const state={today:'2026-11-30',people:[{id:'sas',name:'Sas'}],payments:[]};
const parse=(text,role='worker',data=state)=>intent(text,{role,worker:'sas',state:data});
for(const [role,text] of [
  ['worker','I worked eight hours today and received two thousand rupees'],
  ['worker','నేను ఈరోజు ఎనిమిది గంటలు పని చేశాను, నాకు రెండు వేల రూపాయలు ఇచ్చారు.'],
  ['worker','मैंने आज आठ घंटे काम किया और मुझे दो हजार रुपये मिले।'],
  ['worker','I worked आठ hours and मुझे two thousand रुपये मिले'],
  ['contractor','Sas worked eight hours and I paid him 2,000 rupees'],
  ['contractor','సాస్ ఈరోజు ఎనిమిది గంటలు పని చేశాడు, నేను అతనికి రెండు వేల రూపాయలు ఇచ్చాను.'],
  ['contractor','सास ने आज आठ घंटे काम किया और मैंने उसे दो हजार रुपये दिए।']
]) test(role+' / '+text,()=>{
  const {action}=parse(text,role);
  assert.equal(action.type,'batch');
  const [claim,payment]=action.actions;
  assert.equal(claim.minutes,480);
  assert.equal(payment.type,role==='worker'?'financialReport':'pay');
  assert.equal(payment.amount,200000);
});
test('obligations, promises, receipts, partial payments and matching',()=>{
  for(const [phrase,role] of [['I need to receive 2,000 rupees','worker'],['I need to pay him 2,000 rupees','contractor']])
    assert.equal(parse(phrase,role).action.meaning,'owed');
  const {actions}=parse('My contractor promised me 2,000 rupees but paid only 1,500');
  assert.equal(actions[0].meaning,'promised');assert.equal(actions[1].meaning,'received');
  const parts=parse('I paid Sas 1,500 rupees out of the 2,000 rupees owed','contractor').actions;
  assert.equal(parts[0].amount,150000);assert.equal(parts[1].meaning,'owed');
  assert.equal(parse('I received an advance of 500 rupees today').action.kind,'advance');
  const payment={worker:'sas',kind:'settlement',id:'p',amount:200000,received:null,date:state.today};
  assert.equal(parse('I received only 1500 rupees','worker',{...state,payments:[payment]}).action.received,150000);
  assert.ok(parse('I received 2000 rupees','worker',{...state,payments:[payment,payment]}).error);
  assert.ok(parse('I worked eight hours and received money').error);
});
test('dates, durations, numbers and queries',()=>{
  const a=parse('Yesterday I worked for ten hours with a thirty-minute break').action;
  assert.deepEqual([a.minutes,a.breakMinutes,a.date],[600,30,'2026-11-29']);
  assert.equal(parse('Sas worked ten hours with a one-hour break','contractor').action.breakMinutes,60);
  assert.equal(parse('I worked 7.5 hours').action.minutes,450);
  assert.equal(parse('मैंने आठ घंटे काम किया और तीस मिनट का ब्रेक लिया').action.breakMinutes,30);
  assert.ok(parse('I worked 8 hours with a break').error);
  assert.ok(parse('Have I received 2,000 rupees?').error);
  assert.equal(normalize('two thousand five hundred fifty'), '2550');
  assert.equal(parse('How many hours did I work yesterday?').query,'yesterday');
  assert.equal(parse('My break is over').action.event,'resume');
  assert.equal(parse('I have finished working for today').action.event,'out');
});
test('final result delivered once only after recognition ends; fresh sessions allow repetition',()=>{
  const heard=[];
  for(let i=0;i<2;i++){
    let stopped=0;
    const mic={stop(){stopped++;}};
    captureFinal(mic,t=>heard.push(t),()=>{},()=>assert.fail());
    const event=final=>({results:[Object.assign([{transcript:'check in'}],{isFinal:final})]});
    mic.onresult(event(false));assert.equal(stopped,0);
    mic.onresult(event(true));mic.onresult(event(true));assert.equal(stopped,1);
    assert.equal(heard.length,i);mic.onend();assert.equal(mic.onresult,null);
  }
  assert.deepEqual(heard,['check in','check in']);
});
test('synthesis cancels stale audio, selects a matching voice and rejects an unavailable locale',()=>{
  const calls=[];
  globalThis.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
  globalThis.speechSynthesis={getVoices:()=>[{lang:'te-IN'}],cancel:()=>calls.push('cancel'),speak:u=>calls.push(u.lang)};
  try{
    assert.equal(speak('నమోదైంది','te-IN'),true);assert.equal(speak('दर्ज','hi-IN'),false);
    assert.deepEqual(calls,['cancel','te-IN','cancel']);
  }finally{delete globalThis.speechSynthesis;delete globalThis.SpeechSynthesisUtterance;}
});
