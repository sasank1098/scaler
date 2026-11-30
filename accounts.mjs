import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mutate, requireThat, view } from './domain.mjs';
import { wagePdf } from './statement.mjs';

const derive = promisify(scrypt);
const hash = value => createHash('sha256').update(value).digest('hex');
const lifetime = 30 * 86400;
const languages = ['en-IN','hi-IN','te-IN'];
const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\p{Cc}]/u.test(value);
const publicUser = ({ id, name, role, locale }) => ({ id, name, role, locale });

export function accountRoutes(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('worker','contractor')), locale TEXT NOT NULL,
      salt TEXT NOT NULL, password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS account_sessions (
      token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS account_sessions_expiry ON account_sessions(expires);
    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, contractor TEXT NOT NULL REFERENCES accounts(id),
      site TEXT NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
      worker TEXT REFERENCES accounts(id)
    );
    CREATE INDEX IF NOT EXISTS invitations_owner ON invitations(contractor,expires);
    CREATE TABLE IF NOT EXISTS relationships (
      id TEXT PRIMARY KEY, contractor TEXT NOT NULL REFERENCES accounts(id),
      worker TEXT NOT NULL REFERENCES accounts(id), site TEXT NOT NULL, state TEXT NOT NULL,
      UNIQUE(contractor,worker,site)
    );
    CREATE INDEX IF NOT EXISTS relationships_worker ON relationships(worker);
    CREATE TABLE IF NOT EXISTS work_actions (
      actor TEXT NOT NULL REFERENCES accounts(id), relationship TEXT NOT NULL REFERENCES relationships(id),
      key TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY(actor,relationship,key)
    );
    PRAGMA user_version=2;
  `);
  const getUser = db.prepare('SELECT * FROM accounts WHERE email=?');
  const findSession = db.prepare('SELECT a.* FROM account_sessions s JOIN accounts a ON a.id=s.account WHERE s.token=? AND s.expires>?');
  const findInvite = db.prepare('SELECT i.*, a.name AS contractor_name FROM invitations i JOIN accounts a ON a.id=i.contractor WHERE i.code=?');
  const findRelationship = db.prepare('SELECT * FROM relationships WHERE id=? AND (contractor=? OR worker=?)');
  const listRelationships = db.prepare(`
    SELECT r.id,r.site,w.name AS worker,c.name AS contractor FROM relationships r
    JOIN accounts w ON w.id=r.worker JOIN accounts c ON c.id=r.contractor
    WHERE r.worker=? OR r.contractor=? ORDER BY r.rowid DESC
  `);
  const authAttempts = new Map();
  const timestamp = () => Math.floor(Date.now()/1000);
  const authorize = (raw, maxAge) => 'sva=' + raw + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge +
    (process.env.SECURE_COOKIE === '1' ? '; Secure' : '');
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function session(res,user,previous) {
    const token=randomBytes(32).toString('hex');
    transaction(()=>{
      if(previous) db.prepare('DELETE FROM account_sessions WHERE token=?').run(previous);
      db.prepare('DELETE FROM account_sessions WHERE expires<=?').run(timestamp());
      db.prepare('INSERT INTO account_sessions VALUES (?,?,?)').run(hash(token),user.id,timestamp()+lifetime);
    });
    res.setHeader('Set-Cookie',authorize(token,lifetime));
    return {user:publicUser(user)};
  }
  const invitation = code => {
    requireThat(typeof code==='string' && /^[A-F0-9]{20}$/i.test(code),'Enter the 20-character invitation code.');
    const row=findInvite.get(hash(code.toUpperCase()));
    requireThat(row?.status==='pending' && row.expires>timestamp(),'This invitation is unavailable.',404);
    return row;
  };
  const relationship = (id,user) => {
    const row=findRelationship.get(id ?? '',user.id,user.id);
    requireThat(row,'Work relationship unavailable.',404);
    return row;
  };
  return async (req,res,url,reply,body) => {
    const path=url.pathname;
    const cookie=/(?:^|;\s*)sva=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    const token=cookie ? hash(cookie) : null;
    const user=token ? findSession.get(token,timestamp()) : null;
    if (req.method==='POST' && ['/api/auth/register','/api/auth/login'].includes(path)) {
      const {email,password,name,role,locale}=body ?? {};
      requireThat(typeof email==='string' && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),'Enter a valid email address.');
      requireThat(typeof password==='string' && password.length>=10 && Buffer.byteLength(password)<=256,'Use a password of at least 10 characters and at most 256 bytes.');
      const address=email.trim().toLowerCase();
      const registering=path.endsWith('/register');
      if (registering) requireThat(clean(name,100) && ['worker','contractor'].includes(role) && languages.includes(locale),'Choose an account role, name and language.');
      const minute=Math.floor(timestamp()/60);
      for (const [key,attempt] of authAttempts) if(attempt.minute!==minute) authAttempts.delete(key);
      const limitKey=registering?'registration:'+req.socket.remoteAddress:'login:'+address;
      const attempt=authAttempts.get(limitKey) ?? {minute,count:0};
      authAttempts.set(limitKey,attempt);
      requireThat(++attempt.count<=8,'Too many attempts. Try again in a minute.',429);
      const stored=getUser.get(address);
      const salt=stored?.salt ?? randomBytes(16).toString('hex');
      const derived=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:40*1024*1024});
      if (!registering) {
        const matches=timingSafeEqual(derived,Buffer.from(stored?.password_hash ?? '00'.repeat(64),'hex'));
        requireThat(stored && matches,'Email or password is incorrect.',401);
        return reply(200,session(res,stored,token));
      }
      const account={id:randomUUID(),name:name.trim(),role,locale};
      const result=db.prepare('INSERT OR IGNORE INTO accounts VALUES (?,?,?,?,?,?,?)')
        .run(account.id,address,account.name,role,locale,salt,derived.toString('hex'));
      requireThat(result.changes===1,'An account already uses this email.',409);
      return reply(201,session(res,account,token));
    }
    if (path==='/api/auth/me' && req.method==='GET') return reply(200,{user:user?publicUser(user):null});
    if (path==='/api/auth/logout' && req.method==='POST') {
      if (token) db.prepare('DELETE FROM account_sessions WHERE token=?').run(token);
      res.setHeader('Set-Cookie',authorize('',0));
      return reply(200,{ok:true});
    }
    requireThat(user,'Sign in to continue.',401);
    if(path==='/api/work/language' && req.method==='POST'){
      requireThat(languages.includes(body?.locale),'Choose a supported language.');
      db.prepare('UPDATE accounts SET locale=? WHERE id=?').run(body.locale,user.id);
      return reply(200,{ok:true});
    }
    if (path==='/api/work' && req.method==='GET')
      return reply(200,{user:publicUser(user),relationships:listRelationships.all(user.id,user.id)});
    if (path==='/api/work/invite' && req.method==='POST') {
      requireThat(user.role==='contractor','Only contractors can create invitations.',403);
      requireThat(clean(body?.site,100),'Enter a worksite name.');
      const code=randomBytes(10).toString('hex').toUpperCase();
      const expires=timestamp()+7*86400;
      db.prepare('INSERT INTO invitations(id,code,contractor,site,expires) VALUES (?,?,?,?,?)')
        .run(randomUUID(),hash(code),user.id,body.site.trim(),expires);
      return reply(201,{code,expires});
    }
    if (path==='/api/work/invitation' && req.method==='POST') {
      requireThat(user.role==='worker','Only workers can respond to invitations.',403);
      if (body?.decision===undefined) {
        const row=invitation(body?.code);
        return reply(200,{site:row.site,contractor:row.contractor_name});
      }
      requireThat(['accept','decline'].includes(body.decision),'Choose accept or decline.');
      const result=transaction(()=>{
        const row=invitation(body.code);
        if (body.decision==='accept') {
          const id=randomUUID();
          const initial={
            sites:[{id,name:row.site,contractor:row.contractor_name}], people:[{id:user.id,name:user.name,site:id,locale:user.locale}],
            agreements:[],records:[],payments:[],clocks:[],overtime:[],concerns:[],audit:[]
          };
          db.prepare('INSERT OR IGNORE INTO relationships VALUES (?,?,?,?,?)').run(id,row.contractor,user.id,row.site,JSON.stringify(initial));
        }
        db.prepare('UPDATE invitations SET status=?,worker=? WHERE id=?').run(body.decision,user.id,row.id);
        return {ok:true};
      });
      return reply(200,result);
    }
    if (req.method==='GET' && ['/api/work/state','/api/work/statement'].includes(path)) {
      const row=relationship(url.searchParams.get('relationship'),user);
      const state=view(JSON.parse(row.state),user.role,row.worker);
      if (path.endsWith('/statement')) {
        res.setHeader('Content-Disposition','attachment; filename="ShramVaani-wage-statement.pdf"');
        return reply(200,wagePdf(state,row.worker),'application/pdf');
      }
      return reply(200,state);
    }
    if (['/api/work/action','/api/work/preview'].includes(path) && req.method==='POST') {
      const {key,action,confirmed}=body ?? {};
      requireThat(typeof body?.relationship==='string' && typeof key==='string' && /^[a-f0-9-]{36}$/.test(key) &&
        typeof action?.type==='string' && (path.endsWith('/preview') || confirmed===true),'Review and explicitly confirm the action.');
      requireThat(!['reset','site','person','group'].includes(action.type),'This action is available in the fictional demo only.',403);
      transaction(()=>{
        const row=relationship(body.relationship,user);
        requireThat(action.worker===row.worker,'Use the worker assigned to this relationship.',403);
        const digest=hash(JSON.stringify(action));
        const old=db.prepare('SELECT hash FROM work_actions WHERE actor=? AND relationship=? AND key=?').get(user.id,row.id,key);
        if (old) {
          requireThat(old.hash===digest,'This action key belongs to a different request.',409);
          return;
        }
        const state=JSON.parse(row.state);
        mutate(state,user.role,action);
        if(path.endsWith('/preview')) return;
        db.prepare('UPDATE relationships SET state=? WHERE id=?').run(JSON.stringify(state),row.id);
        db.prepare('INSERT INTO work_actions VALUES (?,?,?,?)').run(user.id,row.id,key,digest);
      });
      return reply(200,{ok:true});
    }
    requireThat(false,'Page unavailable.',404);
  };
}
