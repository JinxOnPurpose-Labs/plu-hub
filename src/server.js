const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const session = require('express-session');
const { createStore } = require('./db');
const { validateItem } = require('../shared/catalog');
const { validateRows,emptyRows } = require('../shared/floor-list');
const {APP_TTL,activeWindow}=require('./session-window');
const { savePhoto } = require('./photos');
const fs = require('node:fs');

const MOBILE = /Android|iPhone|iPad|iPod|Mobile|IEMobile|Windows Phone|Opera Mini|webOS|Silk|Kindle/i;
function createApp(options = {}) {
  const store = options.store || createStore();
  const user = options.user ?? (process.env.AUTH_USER || 'xander');
  const accountId = crypto.createHash('sha256').update('plu-account-v1\0'+user).digest('hex');
  const now = options.now || Date.now;
  const password = options.password ?? process.env.AUTH_PASSWORD;
  if (!password) throw new Error('AUTH_PASSWORD must be configured');
  const secret = options.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(48).toString('hex');
  const secureCookie = options.production === undefined ? 'auto' : options.production;
  const app = express(); const clients = new Set(); const attempts = new Map();
  app.disable('x-powered-by'); app.set('trust proxy', 1); app.set('query parser', 'simple');
  // Set private response policy before parsing, including malformed/oversized errors.
  app.use(['/api/app','/api/floor-list','/api/hidden-items','/api/my-badge'],(_req,res,next)=>{res.set({'Cache-Control':'no-store, private','Pragma':'no-cache'});next();});
  app.use(express.json({ limit: '1mb' })); app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }); next();
  });
  app.use(session({ name: 'pluhub.sid', secret, resave: false, rolling: true, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: secureCookie, maxAge: 3 * 24 * 60 * 60 * 1000 } }));
  app.use(['/api/app','/api/floor-list'],(_req,res,next)=>{res.set({'Cache-Control':'no-store, private','Pragma':'no-cache'});next();});
  const hash = token => crypto.createHash('sha256').update(token).digest('hex');
  const equal = (a, b) => {
    const x = crypto.createHash('sha256').update(String(a || '')).digest();
    const y = crypto.createHash('sha256').update(String(b || '')).digest(); return crypto.timingSafeEqual(x, y);
  };
  function desktop(req, res, next) {
    res.set('Vary', 'User-Agent');
    if (!MOBILE.test(req.get('user-agent') || '')) return next();
    if (req.path.startsWith('/api/')) return res.status(403).json({ error: 'Use the Android app to edit on your phone. Web administration is for desktop browsers.' });
    return res.status(403).type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><title>Desktop admin only</title><main style="font:18px system-ui;max-width:38rem;margin:15vh auto;padding:2rem"><h1>Web admin is desktop-only</h1><p>You can still browse the catalog on your phone, or edit using the PLU Hub Android app.</p><a href="/">Back to the catalog</a></main>');
  }
  function webAuth(req, res, next) {
    if (req.session?.user === user) { req.actor = 'web-admin'; req.accountId=accountId; return next(); }
    if (!req.path.startsWith('/api/')) return res.redirect('/login.html?next=/edit');
    res.status(401).json({ error: 'Sign in to edit the catalog.' });
  }
  function sameOrigin(req, res, next) {
    const origin = req.get('origin');
    if (origin && origin !== `${req.protocol}://${req.get('host')}`) return res.status(403).json({ error: 'Cross-site request rejected' });
    next();
  }
  function csrf(req, res, next) {
    if (!req.session.csrf || !equal(req.get('x-csrf-token'), req.session.csrf)) return res.status(403).json({ error: 'Refresh the page and try again.' });
    next();
  }
  function throttle(req, res, next) {
    const key = req.ip; const now = Date.now();
    for (const [k, v] of attempts) if (now - v.start > 15 * 60 * 1000) attempts.delete(k);
    const v = attempts.get(key) || { start: now, count: 0 }; v.count++; attempts.set(key, v);
    if (v.count > 15) return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
    next();
  }
  function validLogin(req) { return typeof req.body.username === 'string' && typeof req.body.password === 'string' && equal(req.body.username, user) && equal(req.body.password, password); }
  function appAuth(req, res, next) {
    const token = (req.get('authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    if (!token) return res.status(401).json({ error: 'Sign in to edit the catalog.' });
    const row = store.db.prepare('SELECT expires_at,created_at,renewed_at,account_id FROM app_sessions WHERE token_hash=?').get(hash(token));
    const window=activeWindow(row,accountId,now());
    if(!window)return res.status(401).json({ error: 'Your session expired. Sign in again.' });
    req.actor = 'android-app'; req.accountId=row.account_id; req.appExpiresAt=window.expiresAt;req.appIssuedAt=window.issuedAt; req.tokenHash = hash(token); next();
  }
  app.get('/api/health', (_req, res) => res.json({ ok: true, items: store.countItems() }));
  app.get('/api/me', (req, res) => { res.set('Cache-Control', 'no-store'); res.json({ authenticated: req.session?.user === user,
    user: req.session?.user === user ? user : null, accountId: req.session?.user === user ? accountId : null, csrf: req.session?.user === user ? req.session.csrf : null }); });
  app.post('/api/login', desktop, sameOrigin, throttle, (req, res, next) => {
    if (!validLogin(req)) return res.status(401).json({ error: 'Incorrect username or password.' });
    req.session.regenerate(err => { if (err) return next(err); req.session.user = user; req.session.csrf = crypto.randomBytes(24).toString('hex');
      res.set('Cache-Control', 'no-store').json({ ok: true, user, accountId, csrf: req.session.csrf }); });
  });
  app.post('/api/logout', sameOrigin, (req, res) => req.session.destroy(() => { res.clearCookie('pluhub.sid'); res.json({ ok: true }); }));
  app.post('/api/app/login', throttle, (req, res) => {
    if (!validLogin(req)) return res.status(401).json({ error: 'Incorrect username or password.' });
    store.db.prepare('DELETE FROM app_sessions WHERE expires_at<?').run(now());
    const token = crypto.randomBytes(32).toString('base64url'); const createdAt=now(), expiresAt=createdAt+APP_TTL;
    store.db.prepare('INSERT INTO app_sessions(token_hash,expires_at,account_id,created_at,renewed_at) VALUES(?,?,?,?,?)').run(hash(token),expiresAt,accountId,createdAt,createdAt);
    res.set('Cache-Control', 'no-store').json({ ok: true, token, issuedAt:createdAt, expiresAt, user, accountId });
  });
  app.get('/api/app/me', appAuth, (req, res) => res.set('Cache-Control', 'no-store').json({ authenticated: true, user, accountId:req.accountId, issuedAt:req.appIssuedAt, expiresAt:req.appExpiresAt }));
  // Explicit foreground-client operation only. GETs/widget reads never extend a window.
  app.post('/api/app/session/renew',appAuth,(req,res)=>{
    if(req.body!=null&&(Array.isArray(req.body)||typeof req.body!=='object'||Object.keys(req.body).length))return res.status(400).json({error:'No renewal parameters are accepted.'});
    const renewed=store.db.transaction(()=>{
      const row=store.db.prepare('SELECT expires_at,created_at,renewed_at,account_id FROM app_sessions WHERE token_hash=?').get(req.tokenHash),issuedAt=now();
      if(!activeWindow(row,req.accountId,issuedAt))return null;
      const expiresAt=issuedAt+APP_TTL;
      if(!Number.isSafeInteger(expiresAt))return null;
      const change=store.db.prepare('UPDATE app_sessions SET renewed_at=?,expires_at=? WHERE token_hash=? AND account_id=? AND expires_at>?').run(issuedAt,expiresAt,req.tokenHash,req.accountId,issuedAt);
      return change.changes===1?{issuedAt,expiresAt}:null;
    }).immediate();
    if(!renewed)return res.status(401).json({error:'Your session expired. Sign in again.'});
    res.set('Cache-Control','no-store').json({ok:true,authenticated:true,user,accountId:req.accountId,...renewed});
  });
  app.post('/api/app/logout', appAuth, (req, res) => { store.db.prepare('DELETE FROM app_sessions WHERE token_hash=?').run(req.tokenHash); res.json({ ok: true }); });
  function privateFloor(prefix,readGuards,writeGuards){
    const noStore=(_req,res,next)=>{res.set({'Cache-Control':'no-store, private','Pragma':'no-cache'});next();};
    app.get(prefix,noStore,...readGuards,(req,res)=>{
      const saved=store.db.prepare('SELECT revision,rows_json FROM account_floor_lists WHERE account_id=?').get(req.accountId);
      res.json({revision:saved?.revision||0,rows:saved?JSON.parse(saved.rows_json):emptyRows()});
    });
    app.put(prefix,noStore,...writeGuards,(req,res,next)=>{
      let rows;try{if(!req.body||Object.keys(req.body).sort().join(',')!=='revision,rows'||!Number.isSafeInteger(req.body.revision)||req.body.revision<0||req.body.revision>=2147483647)throw Error('Invalid revision.');rows=validateRows(req.body.rows);}catch{return res.status(400).json({error:'Invalid or oversized floor list.'});}
      try{const result=store.db.transaction(()=>{
        const old=store.db.prepare('SELECT revision FROM account_floor_lists WHERE account_id=?').get(req.accountId),revision=old?.revision||0;
        if(revision!==req.body.revision)return{conflict:true,revision};
        const nextRevision=revision+1;
        store.db.prepare('INSERT INTO account_floor_lists(account_id,revision,rows_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,rows_json=excluded.rows_json,updated_at=excluded.updated_at').run(req.accountId,nextRevision,JSON.stringify(rows),now());
        return{revision:nextRevision};
      }).immediate();
      if(result.conflict)return res.status(409).json({error:'Your saved floor list changed on another device. Unsaved edits were kept. Reload explicitly to use the server copy.',revision:result.revision});
      res.json({ok:true,revision:result.revision});
      }catch(error){next(error);}
    });
  }
  privateFloor('/api/app/floor-list',[appAuth],[appAuth]);
  privateFloor('/api/floor-list',[desktop,webAuth,sameOrigin],[desktop,webAuth,sameOrigin,csrf]);
  require('./hidden-items').mountHiddenItems(app,store,{webRead:[desktop,webAuth,sameOrigin],webWrite:[desktop,webAuth,sameOrigin,csrf],nativeAuth:appAuth,now});
  require('./badge').mountBadge(app,store,{webRead:[desktop,webAuth,sameOrigin],nativeAuth:appAuth});
  app.get('/api/items', (_req, res) => {
    res.set({ 'Cache-Control': 'no-cache', ETag: `W/"catalog-${store.revision()}"`, 'X-Catalog-Revision': String(store.revision()) }); res.json(store.listItems());
  });
  app.get('/api/events', (req, res) => {
    if (clients.size >= 100) return res.sendStatus(503);
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders(); res.write(`event: catalog\ndata: ${store.revision()}\n\n`); clients.add(res);
    const timer = setInterval(() => res.write(': keepalive\n\n'), 20000);
    req.on('close', () => { clearInterval(timer); clients.delete(res); });
  });
  function changed() { for (const client of clients) client.write(`event: catalog\ndata: ${store.revision()}\n\n`); }
  const parsed = validateItem;
  function revision(req, res, next) {
    if (req.body.revision !== undefined && (!Number.isInteger(req.body.revision) || req.body.revision < 1)) return res.status(400).json({ error: 'Invalid item revision.' });
    next();
  }
  function errorResult(result, res) {
    if (result.error === 'not_found') { res.status(404).json({ error: 'Item not found.' }); return true; }
    if (result.error === 'conflict') { res.status(409).json({ error: 'This item changed. Refresh before trying again.', current: result.current }); return true; }
    return false;
  }
  function routes(prefix, guards) {
    app.post(prefix, ...guards, (req, res, next) => {
      const item = parsed(req.body); if (item.error) return res.status(400).json(item);
      if (store.getItemByPlu(item.plu)) return res.status(409).json({ error: 'That code already exists.' });
      try { const created = store.createItem(item, req.actor); changed(); res.status(201).json(created); } catch (e) { next(e); }
    });
    app.patch(prefix+'/:id', ...guards, revision, (req, res, next) => {
      const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid item ID.' });
      const known=store.getItemById(id);
      const item = parsed({...req.body,code_type:req.body.code_type??(known?.plu===String(req.body.plu)?known.code_type:undefined)}); if (item.error) return res.status(400).json(item);
      const duplicate = store.getItemByPlu(item.plu); if (duplicate && duplicate.id !== id) return res.status(409).json({ error: 'That code already exists.' });
      try { const r = store.updateItem(id, item, req.body.revision, req.actor); if (errorResult(r, res)) return; changed(); res.json(r.item); } catch (e) { next(e); }
    });
    app.delete(prefix+'/:id', ...guards, revision, (req, res, next) => {
      const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid item ID.' });
      try { const r = store.deleteItem(id, req.body.revision, req.actor); if (errorResult(r, res)) return; changed(); res.json({ ok: true, id }); } catch (e) { next(e); }
    });
  }
  const previews = new Map();
  const photoDir = options.photoDir || process.env.PLU_PHOTO_DIR || path.join(__dirname,'..','data','photos');
  function tools(prefix,guards) {
    const owner=req=>req.actor+':'+(req.tokenHash||req.sessionID);
    app.post(prefix+'/bulk/preview',...guards,(req,res)=>{
      for(const [id,p] of previews)if(p.expires<Date.now())previews.delete(id);
      if(previews.size>=20)return res.status(429).json({error:'Too many pending previews. Wait ten minutes.'});
      const plan=store.previewBulk(req.body.rows);if(plan.errors.length)return res.status(400).json({error:'Fix the import rows before confirming.',errors:plan.errors});
      const id=crypto.randomUUID();previews.set(id,{...plan,owner:owner(req),expires:Date.now()+600000,revision:store.revision()});
      res.set('Cache-Control','no-store').json({previewId:id,rows:plan.rows,expiresAt:Date.now()+600000});
    });
    app.post(prefix+'/bulk/confirm',...guards,(req,res,next)=>{
      const id=req.body.previewId,p=previews.get(id);
      if(!p||p.owner!==owner(req)||p.expires<Date.now())return res.status(410).json({error:'Preview expired or unavailable. Preview again.'});
      previews.delete(id);
      try{const r=store.applyBulk(p.rows,p.revision,req.actor);if(errorResult(r,res))return;changed();res.json(r);}catch(e){next(e);}
    });
    app.post(prefix+'/:id/photo',...guards,revision,(req,res,next)=>{
      const item=store.getItemById(Number(req.params.id));if(!item)return res.status(404).json({error:'Item not found.'});
      if(req.body.revision!==item.revision)return res.status(409).json({error:'This item changed. Refresh before uploading.'});
      let photo='';try{if(req.body.remove!==true)photo=savePhoto(photoDir,req.body.dataUrl);}catch(e){return res.status(400).json({error:e.message});}
      try{const r=store.updateItem(item.id,{photo},item.revision,req.actor,'photo');if(errorResult(r,res))return;changed();res.json(r.item);}catch(e){next(e);}
    });
  }
  tools('/api/items',[desktop,webAuth,sameOrigin,csrf]);tools('/api/app/items',[appAuth]);
  app.get('/photos/:name',(req,res)=>{
    if(!/^[a-f0-9]{64}\.(jpg|png)$/.test(req.params.name))return res.sendStatus(404);
    const file=path.join(photoDir,req.params.name);try{if(!fs.lstatSync(file).isFile())return res.sendStatus(404);}catch{return res.sendStatus(404);}
    res.set({'Cache-Control':'public,max-age=31536000,immutable','Content-Security-Policy':"default-src 'none'"});res.sendFile(file);
  });
  routes('/api/items', [desktop, webAuth, sameOrigin, csrf]);
  routes('/api/app/items', [appAuth]);
  function auditRoutes(prefix, guards) {
    app.get(prefix, ...guards, (_req, res) => res.set('Cache-Control','no-store').json(store.listAudit()));
    app.post(prefix+'/:id/undo', ...guards, (req,res,next) => { try { const r=store.undoItem(Number(req.params.id),req.actor); if(errorResult(r,res))return; changed();res.json(r); } catch(e){next(e);} });
    app.post(prefix+'/:id/restore', ...guards, (req, res, next) => {
      try { const r = store.restoreItem(Number(req.params.id), req.actor); if (errorResult(r, res)) return; changed(); res.json(r.item); } catch (e) { next(e); }
    });
  }
  auditRoutes('/api/audit', [desktop, webAuth, sameOrigin, csrf]);
  auditRoutes('/api/app/audit', [appAuth]);
  const publicDir = path.join(__dirname, '..', 'public');
  app.use((req, res, next) => {
    let route; try { route = decodeURIComponent(req.path).toLowerCase().replace(/\/+$/, ''); } catch { return res.sendStatus(400); }
    if (!['/edit','/edit.html','/login.html'].includes(route)) return next();
    desktop(req, res, () => {
      if (route === '/login.html') return res.sendFile(path.join(publicDir, 'login.html'));
      webAuth(req, res, () => res.sendFile(path.join(publicDir, 'edit.html')));
    });
  });
  app.use(express.static(publicDir, { etag: true, maxAge: 0 }));
  app.use((err, _req, res, _next) => { console.error('PLU request failed:', err.code || err.name); const status = [400,413].includes(err.status) ? err.status : 500; res.status(status).json({ error: status === 500 ? 'Could not complete this request.' : 'Invalid or oversized request body.' }); });
  app.locals.store = store; app.locals.closeStreams = () => { for (const c of clients) c.end(); clients.clear(); };
  return app;
}
if (require.main === module) {
  const app = createApp(); const server = app.listen(Number(process.env.PORT)||3000, '0.0.0.0', () => console.log('PLU Hub ready'));
  for (const signal of ['SIGTERM','SIGINT']) process.on(signal, () => { app.locals.closeStreams(); server.close(() => { app.locals.store.close(); process.exit(0); }); });
}
module.exports = { createApp, MOBILE };
