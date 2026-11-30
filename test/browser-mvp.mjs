import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createApp } from '../server.mjs';

const [chromePath,external,restartContainer]=process.argv.slice(2);
if(!chromePath) throw Error('Pass the Chrome executable and optionally an application URL.');
const dir=mkdtempSync(join(tmpdir(),'shramvaani-mvp-chrome-'));
const server=external?null:createApp(dir).listen(0,'127.0.0.1');
if(server) await once(server,'listening');
const base=external ?? 'http://127.0.0.1:'+server.address().port;
const chrome=spawn(chromePath,['--headless','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label){
  const deadline=Date.now()+(external?45000:15000);
  while(Date.now()<deadline){
    const value=await fn();
    if(value) return value;
    await sleep(100);
  }
  throw Error('Timed out: '+label);
}
let ws, closeBrowser;
try {
  const port=await until(()=>{
    try { return readFileSync(join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]; } catch { return null; }
  },'Chrome start');
  const browser=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();
  ws=new WebSocket(browser.webSocketDebuggerUrl);
  await once(ws,'open');
  let seq=0;
  const requests=new Map();
  ws.onmessage=event=>{
    const result=JSON.parse(event.data);
    const request=requests.get(result.id);
    if (!request) return;
    requests.delete(result.id);
    if(result.error) request.reject(Error(JSON.stringify(result.error)));
    else request.resolve(result.result);
  };
  function call(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      const id=++seq;
      requests.set(id,{resolve,reject});
      ws.send(JSON.stringify({id,method,params,sessionId}));
    });
  }
  closeBrowser=()=>call('Browser.close');
  async function tab(){
    const {browserContextId}=await call('Target.createBrowserContext');
    await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir,browserContextId});
    const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const run=async expression=>{
      const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true},sessionId);
      if(result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    const wait=(expression,label)=>until(async()=>{
      try { return await run(expression); }
      catch(error){
        if(!/context|navigated|frame/i.test(error.message)) throw error;
        return false;
      }
    },label);
    const visit=path=>call('Page.navigate',{url:base+path},sessionId);
    const click=selector=>run('document.querySelector('+JSON.stringify(selector)+')?.click()');
    const choose=label=>run(`[...document.querySelectorAll('button')].find(x=>x.textContent===${JSON.stringify(label)})?.click()`);
    const fill=(selector,entries)=>run(`{const form=document.querySelector(${JSON.stringify(selector)});for(const [name,value] of Object.entries(${JSON.stringify(entries)}))form.elements[name].value=value;form.requestSubmit();true}`);
    const review=async()=>{
      await wait("document.querySelector('#review')?.open",'confirmation modal');
      // The dialog closes before its queued close handler runs. Discard the previous success message.
      await run("document.querySelector('#message').textContent='';document.querySelector('#review button[value=confirm]').click();true");
      await wait("!document.querySelector('#review')?.open && !document.querySelector('#content').inert && document.querySelector('#message')?.textContent.startsWith('Saved.')",'confirmed action');
    };
    return {run,visit,wait,click,choose,fill,review,sessionId};
  }
  const contractor=await tab();
  const worker=await tab();
  const fixture=randomUUID().slice(0,10);
  for(const [client,role,name] of [[contractor,'contractor','MVP QA Contractor'],[worker,'worker','MVP QA Worker']]){
    await client.visit('/');
    await client.wait("Boolean(document.querySelector('#"+role+"-register')?.onclick)",'landing register');
    for(const width of [360,390,412]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:true},client.sessionId);
      assert.equal(await client.run("document.documentElement.scrollWidth<=innerWidth"),true,'landing width '+width);
    }
    await client.click('#'+role+'-register');
    await client.wait("document.querySelector('#auth-dialog')?.open",'registration dialog');
    await client.fill('#auth-form',{name,email:role+'-'+fixture+'@example.test',password:'temporary-fixture-'+fixture});
    await client.wait(`(()=>{const error=document.querySelector('#auth-status')?.textContent;if(error)throw Error(error);return Boolean(document.querySelector('.connection-form'));})()`,'authenticated '+role+' workspace');
  }
  await contractor.run("document.querySelector('.connection-form input').value='MVP QA site';document.querySelector('.connection-form').requestSubmit();true");
  const code=await contractor.wait("document.querySelector('.invite-code')?.textContent",'invite code');
  await worker.run("document.querySelector('.connection-form input').value="+JSON.stringify(code)+";document.querySelector('.connection-form').requestSubmit();true");
  await worker.wait("document.querySelector('#connections').textContent.includes('invited you')",'invitation preview');
  await worker.choose('Accept invitation');
  await worker.wait("document.querySelector('#greeting').textContent==='Hello, MVP QA Worker'",'accepted relationship');
  await contractor.choose('Refresh work relationships');
  await contractor.wait("document.querySelector('#agreements details')",'contractor relationship');
  await contractor.run("document.querySelector('#agreements details').open=true;document.querySelector('#agreements form').requestSubmit();true");
  await contractor.review();
  const focus=client=>call('Page.bringToFront',{},client.sessionId);
  await focus(worker);
  await worker.wait("document.querySelector('#agreements')?.textContent.includes('Proposed')",'proposal synchronized without reload');
  await worker.choose('Accept');
  await worker.review();
  // Exercise browser event order without using a real microphone or audio device.
  await worker.run(`window.audioProbe={spoken:[],started:0,stopped:0};
    window.SpeechRecognition=class {
      start(){audioProbe.started++;audioProbe.mic=this;this.onstart?.();}
      stop(){audioProbe.stopped++;queueMicrotask(()=>this.onend?.());}
      abort(){this.onend?.();}
    };
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      speaking:false,cancel(){this.speaking=false;},getVoices(){return [{lang:'en-IN'},{lang:'hi-IN'}];},
      speak(u){this.speaking=true;audioProbe.spoken.push(u);},
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    window.finishAudio=()=>{speechSynthesis.speaking=false;audioProbe.spoken.at(-1)?.onend?.();};
    window.deliverFinal=text=>{
      document.querySelector('#mic').click();
      const mic=audioProbe.mic;
      for(const isFinal of [false,true,true]) mic.onresult({results:[Object.assign([{transcript:text}],{isFinal})]});
    };true`);
  for(let count=1;count<=2;count++){
    await worker.run("deliverFinal('How much money is pending?');true");
    await worker.wait('audioProbe.spoken.length==='+count,'one response to finalized result');
    await worker.click('#mic');
    assert.equal(await worker.run('audioProbe.started'),count,'listening blocked during playback');
    await worker.run('finishAudio();true');
  }
  await focus(contractor);
  await contractor.wait("document.querySelector('#agreements')?.textContent.includes('Active')",'worker acceptance synchronized');
  for(const [client,minutes] of [[worker,10],[contractor,8]]){
    await focus(client);
    await client.wait("document.querySelector('#hours form')",'attendance form');
    await client.run("document.querySelector('#hours details').open=true");
    if(client===worker){
      await client.run("document.querySelector('#transcript').value='I worked ten hours and I need to receive two thousand rupees';document.querySelector('#voice-form').requestSubmit();true");
      await client.wait("document.querySelector('#review').open && document.querySelector('#summary').textContent.includes('2,000')",'multi-action review');
      assert.equal(await client.run('audioProbe.spoken.length'),3,'one spoken confirmation');
      await client.run('finishAudio();true');
    }else await client.fill('#hours form',{minutes});
    await client.review();
    if(client===worker){
      assert.equal(await client.run('audioProbe.spoken.length'),4,'one spoken success');
      await client.run('finishAudio();true');
    }
  }
  await contractor.wait("document.querySelector('#disputes')?.textContent.includes('₹300')",'₹300 dispute');
  await focus(worker);
  await worker.wait("document.querySelector('#disputes')?.textContent.includes('₹300')",'worker sees both claims');
  await focus(contractor);
  await contractor.run("[...document.querySelectorAll('#disputes details')].find(x=>x.querySelector('summary')?.textContent==='Propose resolution').open=true");
  await contractor.fill('#disputes details[open] form',{minutes:10});
  await contractor.review();
  await focus(worker);
  await worker.wait("document.querySelector('#disputes')?.textContent.includes('accept resolution')",'resolution offer');
  await worker.choose('accept resolution');
  await worker.review();
  await focus(contractor);
  await contractor.wait("document.querySelector('#disputes')?.textContent.includes('Mutually resolved')",'shared resolution');
  await contractor.run("document.querySelector('#payments details').open=true");
  await contractor.fill('#payments form',{amount:800});
  await contractor.review();
  await focus(worker);
  await worker.wait("document.querySelector('#payments article input[name=received]')",'worker payment');
  await worker.run("document.querySelector('#payments details').open=true; document.querySelector('#payments form').requestSubmit();true");
  await worker.review();
  await focus(contractor);
  await contractor.wait("document.querySelector('#payments')?.textContent.includes('Acknowledged')",'receipt synchronized');
  await focus(worker);
  const available=expected=>worker.wait("document.querySelectorAll('[data-step]').length===4 && JSON.stringify([...document.querySelectorAll('[data-step]:enabled')].map(x=>x.dataset.step))==="+JSON.stringify(JSON.stringify(expected)),'attendance controls '+expected);
  await available(['in']);
  for(const [event,next] of [['in',['break','out']],['break',['resume']],['resume',['break','out']],['break',['resume']],['resume',['break','out']],['out',[]]]){
    await worker.click('[data-step="'+event+'"]');
    await worker.review();
    await available(next);
    if(event==='in'||event==='break'){await worker.visit('/workspace');await available(next);}
  }
  await worker.visit('/workspace');
  await worker.wait("document.querySelector('#payments')?.textContent.includes('Acknowledged')",'persistent payment');
  const pdf=await worker.run("(async()=>{const r=await fetch(document.querySelector('#export-pdf').href);return [r.status,r.headers.get('content-type'),(await r.text()).startsWith('%PDF-')];})()");
  assert.deepEqual(pdf,[200,'application/pdf',true]);
  await worker.click('#export-pdf');
  const download=join(dir,'ShramVaani-wage-statement.pdf');
  await until(()=>{
    try { return readFileSync(download,'utf8').includes('Outstanding: INR 300.00'); } catch { return false; }
  },'wage statement download');
  if (process.env.SHRAMVAANI_TEST_PDF) copyFileSync(download,process.env.SHRAMVAANI_TEST_PDF);
  if (restartContainer) {
    execFileSync('docker',['restart',restartContainer],{stdio:'inherit'});
    await until(async()=>{
      try { return (await fetch(base+'/api/health')).ok; } catch { return false; }
    },'deployment restart');
    await worker.visit('/workspace');
    await worker.wait("document.querySelector('#payments')?.textContent.includes('Acknowledged')",'worker after restart');
    await contractor.visit('/workspace');
    await contractor.wait("document.querySelector('#disputes')?.textContent.includes('Mutually resolved')",'contractor after restart');
  }
  for(const width of [360,390,412]){
    for (const client of [worker,contractor]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:true},client.sessionId);
      assert.equal(await client.run("innerWidth==="+width+" && document.documentElement.scrollWidth<=innerWidth && document.querySelector('#mic').offsetWidth>=44"),true,'dashboard width '+width);
    }
  }
  async function formByTitle(client,area,title,values={}){
    const selector=JSON.stringify(area+' details'),caption=JSON.stringify(title);
    const lookup=`[...document.querySelectorAll(${selector})].find(x=>x.querySelector('summary')?.textContent===${caption})`;
    await client.wait('Boolean('+lookup+')','form '+title);
    const submitted=await client.run(`{const d=${lookup};d.open=true;const f=d.querySelector('form');for(const [k,v] of Object.entries(${JSON.stringify(values)}))f.elements[k].value=v;const issue=[...f.elements].find(e=>!e.validity?.valid && e.willValidate);if(!issue)f.requestSubmit();issue?issue.name+': '+issue.validationMessage:document.querySelector('#review').open?'open':document.querySelector('#message').textContent}`);
    assert.equal(submitted,'open',title+' should open a confirmation ('+submitted+')');
    await client.review();
  }
  const contains=(client,selector,word)=>client.wait('document.querySelector('+JSON.stringify(selector)+')?.textContent.includes('+JSON.stringify(word)+')',word);
  await focus(worker);
  await formByTitle(worker,'#disputes','Private concern',{note:'QA private '+fixture});
  await formByTitle(worker,'#disputes','Raise dispute',{category:'Missing payment',note:'Review missing transfer '+fixture});
  await focus(contractor);
  await contains(contractor,'#disputes','Review missing transfer '+fixture);
  assert.equal(await contractor.run("document.body.textContent.includes("+JSON.stringify('QA private '+fixture)+")"),false);
  await formByTitle(contractor,'#disputes','Reject',{note:'Please check the bank date'});
  await focus(worker);
  await contains(worker,'#disputes','Please check the bank date');
  await formByTitle(worker,'#disputes','Propose an alternative',{note:'Discuss the transfer on Saturday'});
  await focus(contractor);
  await contains(contractor,'#disputes','Discuss the transfer on Saturday');
  await contractor.choose('Accept resolution');await contractor.review();
  await focus(worker);await contains(worker,'#disputes','Resolved');

  async function newSite(site){
    await focus(contractor);
    await contractor.run("document.querySelector('.connection-form input').value="+JSON.stringify(site)+";document.querySelector('.connection-form').requestSubmit();true");
    const fresh=await contractor.wait("document.querySelector('.invite-code')?.textContent && document.querySelector('.invite-code').textContent!=="+JSON.stringify(newSite.lastCode ?? code)+" && document.querySelector('.invite-code').textContent",'new invitation');
    newSite.lastCode=fresh;
    await focus(worker);
    await worker.run("document.querySelector('.connection-form input').value="+JSON.stringify(fresh)+";document.querySelector('.connection-form').requestSubmit();true");
    await contains(worker,'#connections','invited you to '+site);
    await worker.choose('Accept invitation');
    for(const client of [worker,contractor]){
      await focus(client);
      await client.wait("[...document.querySelectorAll('#relationship option')].some(x=>x.text.includes("+JSON.stringify(site)+"))",'new worksite listed');
      await client.run("{const sel=document.querySelector('#relationship'); sel.value=[...sel.options].find(x=>x.text.includes("+JSON.stringify(site)+")).value;sel.dispatchEvent(new Event('change'));true}");
      await contains(client,'#agreements',client===worker?'not proposed':'No work agreement');
    }
    await formByTitle(contractor,'#agreements','Create work agreement');
    await focus(worker);await contains(worker,'#agreements','Proposed');
    await worker.choose('Accept');await worker.review();
  }
  async function say(client,text){
    await client.run("document.querySelector('#transcript').value="+JSON.stringify(text)+";document.querySelector('#voice-form').requestSubmit();true");
    await client.review();
  }
  for(const [speaker,reviewer] of [[worker,contractor],[contractor,worker]]){
    const fromWorker=speaker===worker;
    await newSite('Bilateral QA '+(fromWorker?'one':'two')+' '+fixture);
    await focus(speaker);await contains(speaker,'#agreements','Active');
    await say(speaker,fromWorker?'I worked eight hours and received 900 rupees':'He worked eight hours and I paid him 900 rupees');
    await contains(speaker,'#hours',fromWorker?'Awaiting contractor response':'Awaiting worker response');
    await focus(reviewer);await contains(reviewer,'#hours','Accept hours');
    await reviewer.choose('Accept hours');await reviewer.review();
    if(fromWorker)await formByTitle(reviewer,'#payments','Confirm payment made');
    else await say(reviewer,'Confirm that I received 900 rupees');
    await focus(speaker);
    await contains(speaker,'#hours','Confirmed');
    await contains(speaker,'#payments','Acknowledged');
    if(!fromWorker){
      await focus(worker);await say(worker,'I received 900 rupees');
      assert.equal(await worker.run("document.querySelectorAll('#payments input[name=received]').length"),0);
      assert.equal(await worker.run("[...document.querySelectorAll('#payments article h3')].filter(x=>x.textContent==='₹900 · settlement').length"),1);
      await contains(worker,'#payments','Linked payment');
    }
  }
  console.log('Bilateral browser checks passed: private concern, shared dispute, rejection and revised resolution, both compound submission directions, counterparty hours and receipt review, acknowledged payment link.');
  await worker.visit('/demo');
  await worker.wait("document.querySelector('#disputes')?.textContent.includes('₹300')",'isolated Raju demo');
  await worker.run(`for(const [id,value] of Object.entries({role:'contractor',worker:'suresh',locale:'te-IN'})){const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change'));}true`);
  await worker.visit('/demo');
  await worker.wait("document.querySelector('#worker')?.value==='suresh' && document.querySelector('#role').value==='contractor' && document.querySelector('#locale').value==='te-IN'",'demo selections after reload');
  console.log('Browser MVP passed: independent sessions, invitation, agreement, attendance, dispute, payment, PDF download, mobile widths and demo refresh.'+(restartContainer?' Both accounts and records survived container restart.':''));
} finally {
  if (chrome.exitCode===null && chrome.signalCode===null) {
    const exited=once(chrome,'exit');
    if(closeBrowser) await Promise.race([closeBrowser(),exited,sleep(1500)]);
    if(chrome.exitCode===null && chrome.signalCode===null) {
      await Promise.race([exited,sleep(1000)]);
      if(chrome.exitCode===null && chrome.signalCode===null) chrome.kill();
      await Promise.race([exited,sleep(1500)]);
    }
  }
  ws?.close();
  if(server){const closed=once(server,'close');server.close();await closed;}
  try { rmSync(dir,{recursive:true,force:true,maxRetries:12,retryDelay:150}); }
  catch(error) { console.warn('Chrome temporary profile could not be removed: '+error.code); }
}
