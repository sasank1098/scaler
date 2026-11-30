import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mutate, requireThat, seed, view } from './domain.mjs';
import { accountRoutes } from './accounts.mjs';
import { wagePdf } from './statement.mjs';

const assets = new Map([
  ['/', ['landing.html','text/html']], ['/demo',['index.html','text/html']], ['/workspace',['index.html','text/html']],
  ['/style.css',['style.css','text/css']], ['/landing.mjs',['landing.mjs','text/javascript']],
  ['/app.mjs',['app.mjs','text/javascript']], ['/voice.mjs',['voice.mjs','text/javascript']]
]);
const base = new URL('./public/', import.meta.url);
export function createApp(directory = process.env.DATA_DIR || './data') {
  mkdirSync(directory, { recursive:true });
  const db = new DatabaseSync(resolve(directory,'shramvaani.sqlite'));
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, state TEXT NOT NULL, touched INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS actions (
      session TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, key TEXT NOT NULL,
      hash TEXT NOT NULL, PRIMARY KEY (session, key)
    );
    CREATE INDEX IF NOT EXISTS sessions_touched ON sessions(touched);
  `);
  const account = accountRoutes(db);
  const sessionOwner=db.prepare('SELECT account FROM account_sessions WHERE token=? AND expires>?');
  const select = db.prepare('SELECT state FROM sessions WHERE id=?');
  const insert = db.prepare('INSERT INTO sessions VALUES (?,?,?)');
  const update = db.prepare('UPDATE sessions SET state=?, touched=? WHERE id=?');
  const findAction = db.prepare('SELECT hash FROM actions WHERE session=? AND key=?');
  const addAction = db.prepare('INSERT INTO actions VALUES (?,?,?)');
  const limits = new Map();
  const server = createServer(async (req,res) => {
    const reply = (code, payload, type = 'application/json') => {
      res.writeHead(code, { 'Content-Type':type + (type==='application/pdf'?'':'; charset=utf-8') });
      res.end(type === 'application/json' ? JSON.stringify(payload) : payload);
    };
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','microphone=(self), camera=(), geolocation=()');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const url = new URL(req.url,'http://localhost');
      if (req.method === 'GET' && assets.has(url.pathname)) {
        const [file,type] = assets.get(url.pathname);
        return reply(200,readFileSync(new URL(file,base)),type);
      }
      if (req.method === 'GET' && url.pathname === '/api/health') {
        db.prepare('SELECT 1').get();
        return reply(200,{status:'ok'});
      }
      const real = url.pathname.startsWith('/api/auth/') || url.pathname==='/api/work' || url.pathname.startsWith('/api/work/');
      requireThat(real || ['/api/state','/api/action','/api/preview','/api/statement'].includes(url.pathname),'Page unavailable.',404);
      // Tunnel clients share a socket peer. Authenticate the cookie before assigning an account quota.
      const authToken=/(?:^|;\s*)sva=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      const owner=authToken && sessionOwner.get(createHash('sha256').update(authToken).digest('hex'),Math.floor(Date.now()/1000));
      const address = owner ? 'account:'+owner.account : req.socket.remoteAddress;
      const bucket = Math.floor(Date.now() / 60000);
      const rate = limits.get(address);
      if (!rate || rate.bucket !== bucket) {
        for (const [key,value] of limits) if (value.bucket !== bucket) limits.delete(key);
        limits.set(address,{bucket,count:1});
      } else requireThat(++rate.count <= 240,'Please wait a minute and try again.',429);
      let body;
      if (req.method==='POST') {
        requireThat(req.headers['sec-fetch-site'] !== 'cross-site' && /^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''),'Use the same-site application.',403);
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 16000) return reply(413,{error:'Request too large.'});
          chunks.push(chunk);
        }
        try { body = JSON.parse(Buffer.concat(chunks)); } catch { requireThat(false,'Invalid JSON.'); }
      }
      if (real) return await account(req,res,url,reply,body);
      const token = /(?:^|;\s*)sv=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      let session = token && createHash('sha256').update(token).digest('hex');
      let saved = session && select.get(session);
      if (url.pathname==='/api/statement' && req.method==='GET') {
        requireThat(saved,'Open the demo before exporting.',401);
        const worker=url.searchParams.get('worker') ?? 'raju';
        const state=view(JSON.parse(saved.state),'worker',worker);
        requireThat(state.balances[worker] && Object.hasOwn(state.balances,worker),'Worker unavailable.',404);
        res.setHeader('Content-Disposition','attachment; filename="ShramVaani-demo-wage-statement.pdf"');
        return reply(200,wagePdf(state,worker),'application/pdf');
      }
      if (url.pathname === '/api/state' && req.method === 'GET') {
        if (!saved) {
          const secret = randomBytes(32).toString('hex');
          session = createHash('sha256').update(secret).digest('hex');
          saved = { state:JSON.stringify(seed()) };
          insert.run(session,saved.state,Date.now());
          res.setHeader('Set-Cookie','sv=' + secret + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000' + (process.env.SECURE_COOKIE === '1' ? '; Secure' : ''));
        }
        const role = url.searchParams.get('role');
        const worker = url.searchParams.get('worker') ?? 'raju';
        requireThat(role === 'worker' || role === 'contractor','Choose a demo role.');
        return reply(200,view(JSON.parse(saved.state),role,worker));
      }
      if(url.pathname==='/api/preview' && req.method==='POST'){
        requireThat(saved,'Open the demo first.',401);
        requireThat(body?.action && typeof body.action.type==='string','Choose a supported action.');
        mutate(JSON.parse(saved.state),body.role,body.action);
        return reply(200,{ok:true});
      }
      requireThat(url.pathname === '/api/action' && req.method === 'POST','Method not allowed.',405);
      requireThat(saved,'Open the demo before submitting actions.',401);
      const { role, key, action, confirmed } = body ?? {};
      requireThat(['worker','contractor'].includes(role) && typeof key === 'string' && /^[a-f0-9-]{36}$/.test(key) && action && typeof action.type === 'string' && confirmed === true,'Review and explicitly confirm this action.');
      const hash = createHash('sha256').update(JSON.stringify({role,action})).digest('hex');
      db.exec('BEGIN IMMEDIATE');
      try {
        const existing = findAction.get(session,key);
        if (existing) requireThat(existing.hash === hash,'This action key already belongs to a different request.',409);
        else {
          const state = JSON.parse(select.get(session).state);
          if (action.type === 'reset') update.run(JSON.stringify(seed()),Date.now(),session);
          else {
            mutate(state,role,action);
            update.run(JSON.stringify(state),Date.now(),session);
          }
          addAction.run(session,key,hash);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return reply(200,{ok:true});
    } catch (error) {
      if (!error.status) console.error(error.name);
      if (!res.headersSent) reply(error.status ?? 500,{error:error.status ? error.message : 'Unable to complete the request.'});
    }
  });
  server.on('close',() => db.close());
  return server;
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port,'0.0.0.0',() => console.log('ShramVaani listening on port ' + port));
}
