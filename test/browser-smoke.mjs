import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createApp } from '../server.mjs';

const chromePath = process.argv[2];
if (!chromePath) throw Error('Pass the path to a Chrome or Chromium executable.');
const directory = mkdtempSync(join(tmpdir(),'shramvaani-browser-'));
const server = createApp(directory).listen(0,'127.0.0.1');
await once(server,'listening');
const chrome = spawn(chromePath,['--headless','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+directory,'http://127.0.0.1:'+server.address().port+'/demo'],{stdio:'ignore',windowsHide:true});
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,message) {
  for (let attempt=0;attempt<60;attempt++) {
    const value=await fn();
    if (value) return value;
    await delay(100);
  }
  throw Error(message);
}
let socket;
try {
  const port=await until(()=>{
    try { return readFileSync(join(directory,'DevToolsActivePort'),'utf8').split('\n')[0]; } catch { return null; }
  },'Chrome DevTools did not start.');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);
  await once(socket,'open');
  let id=0;
  function evaluate(expression) {
    return new Promise((resolve,reject)=>{
      const key=++id;
      const listener=event=>{
        const data=JSON.parse(event.data);
        if (data.id!==key) return;
        socket.removeEventListener('message',listener);
        if (data.error || data.result.exceptionDetails) reject(Error(JSON.stringify(data.error ?? data.result.exceptionDetails)));
        else resolve(data.result.result.value);
      };
      socket.addEventListener('message',listener);
      socket.send(JSON.stringify({id:key,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
    });
  }
  await until(()=>evaluate("document.querySelector('#greeting')?.textContent==='Hello, Raju'"),'Worker dashboard did not load.');
  assert.equal(await evaluate("document.querySelector('#disputes').textContent.includes('₹300')"),true);
  await evaluate("document.querySelector('#role').value='contractor'; document.querySelector('#role').dispatchEvent(new Event('change')); true");
  await until(()=>evaluate("document.querySelector('#greeting').textContent==='Contractor dashboard'"),'Role switch did not render.');
  await evaluate("document.querySelector('#transcript').value='I paid Raju 300 rupees through UPI for wages today'; document.querySelector('#voice-form').requestSubmit(); true");
  await until(()=>evaluate("document.querySelector('#review').open && document.querySelector('#summary').textContent.includes('₹300')"),'Payment preview did not open.');
  assert.equal(await evaluate("document.querySelector('#payments').textContent.includes('Awaiting worker response')"),false);
  await evaluate("document.querySelector('#review button[value=confirm]').click(); true");
  await until(()=>evaluate("document.querySelector('#payments').textContent.includes('Awaiting worker response')"),'Confirmed payment did not render.');
  console.log('Chrome smoke passed: dashboard, seeded dispute, role switch, typed intent, and payment review.');
} finally {
  if(chrome.exitCode===null){
    const exited=once(chrome,'exit');
    if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({id:0,method:'Browser.close'}));
    await Promise.race([exited,delay(2000)]);
    if(chrome.exitCode===null && !chrome.killed){chrome.kill();await Promise.race([exited,delay(1500)]);}
  }
  socket?.close();
  const closed=once(server,'close');
  server.close();
  await closed;
  rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
