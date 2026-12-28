/// <reference path="../pb_data/types.d.ts" />
// What the server adds to PocketBase: the shared rules on every write, the activity log, proposals, the first setup.
// Functions are written inside the handlers on purpose: PocketBase runs each handler in its own isolated context.

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/server.js`), collection = e.collection.name;
  const { data, errors } = S.rules.clean(collection, S.sent(e, collection), false);
  if (errors.length) S.refuse(errors);
  S.put(e.record, data);
  if (!e.hasSuperuserAuth()) e.record.set('owner', e.auth.id);
  if (e.record.getString('space') !== 'shared') e.record.set('space', 'personal');
  e.next();
  S.log(e.app, e.auth.id && !e.hasSuperuserAuth() ? e.auth.id : '', collection, e.record.id, 'create', S.rules.nameOf(collection, data));
}, 'tasks', 'projects', 'goals', 'events', 'transactions', 'clients', 'notes');

onRecordUpdateRequest((e) => {
  const S = require(`${__hooks}/server.js`), collection = e.collection.name;
  const before = S.plain(e.app.findRecordById(collection, e.record.id), collection);
  const { data, errors } = S.rules.clean(collection, S.sent(e, collection), true);
  if (errors.length) S.refuse(errors);
  S.put(e.record, data);
  e.next();
  const changes = S.rules.changesBetween(collection, before, data);
  if (Object.keys(changes).length) S.log(e.app, e.hasSuperuserAuth() ? '' : e.auth.id, collection, e.record.id, 'update', S.rules.nameOf(collection, S.plain(e.record, collection)), changes);
}, 'tasks', 'projects', 'goals', 'events', 'transactions', 'clients', 'notes');

onRecordDeleteRequest((e) => {
  const S = require(`${__hooks}/server.js`), collection = e.collection.name, name = S.rules.nameOf(collection, S.plain(e.record, collection)), id = e.record.id;
  e.next();
  S.log(e.app, e.hasSuperuserAuth() ? '' : e.auth.id, collection, id, 'delete', name);
}, 'tasks', 'projects', 'goals', 'events', 'transactions', 'clients', 'notes');

onRecordUpdateRequest((e) => {
  const name = e.record.getString('name').trim();
  if (!name) throw new BadRequestError('Write a name for the company.');
  if (!/^[A-Z]{3}$/.test(e.record.getString('currency'))) throw new BadRequestError('Choose a currency.');
  e.record.set('name', name);
  e.next();
}, 'workspace');

// Many rows from a file: all of them or none, and one line in the activity log.
routerAdd('POST', '/api/founder/import', (e) => {
  const S = require(`${__hooks}/server.js`), body = e.requestInfo().body, collection = String(body.collection || ''), rows = body.rows || [];
  if (collection !== 'transactions' && collection !== 'clients') throw new BadRequestError('Only transactions and clients can be imported.');
  if (!rows.length || rows.length > 5000) throw new BadRequestError('A file can have from 1 to 5000 rows.');
  $app.runInTransaction((tx) => {
    const table = tx.findCollectionByNameOrId(collection);
    for (let i = 0; i < rows.length; i++) {
      const { data, errors } = S.rules.clean(collection, rows[i], false);
      if (errors.length) throw new BadRequestError(`Row ${i + 1}: ${errors[0].message}`);
      const record = new Record(table);
      S.put(record, data); record.set('owner', e.auth.id); record.set('space', body.space === 'personal' ? 'personal' : 'shared');
      tx.save(record);
    }
    S.log(tx, e.auth.id, collection, '', 'import', `${rows.length} rows from a file`);
  });
  return e.json(200, { count: rows.length });
}, $apis.requireAuth('users'), $apis.bodyLimit(8000000));

routerAdd('POST', '/api/founder/propose', (e) => {
  const S = require(`${__hooks}/server.js`), body = e.requestInfo().body, from = e.auth.id, collection = String(body.collection || '');
  const others = $app.findRecordsByFilter('users', 'id != {:me}', '', 1, 0, { me: from });
  if (!others.length) throw new BadRequestError('You have no partner yet. Add one in Settings.');
  let target = null, record = null;
  if (body.targetId && S.rules.COLLECTIONS[collection]) {
    try { record = $app.findRecordById(collection, String(body.targetId)); } catch (_) { record = null; }
    if (record) { target = S.plain(record, collection); target.owner = record.getString('owner'); }
  }
  const result = S.rules.checkProposal({ collection: collection, action: String(body.action || ''), data: body.data || {}, reason: body.reason }, from, others[0].id, target);
  if (result.errors.length) throw new BadRequestError(result.errors[0]);
  const proposal = new Record($app.findCollectionByNameOrId('proposals')), name = S.rules.nameOf(collection, target || result.data);
  S.put(proposal, { from: from, to: others[0].id, collection: collection, action: body.action, targetId: record ? record.id : '', targetName: name, data: result.data, reason: result.reason, status: 'pending', note: '' });
  $app.runInTransaction((tx) => { tx.save(proposal); S.log(tx, from, 'proposals', proposal.id, 'propose', name); });
  return e.json(200, { id: proposal.id });
}, $apis.requireAuth('users'));

routerAdd('POST', '/api/founder/decide', (e) => {
  const S = require(`${__hooks}/server.js`), body = e.requestInfo().body, me = e.auth.id;
  let status = '';
  $app.runInTransaction((tx) => {
    let p = null;
    try { p = tx.findRecordById('proposals', String(body.id || '')); } catch (_) { p = null; }
    if (!p || p.getString('to') !== me || p.getString('status') !== 'pending') throw new ForbiddenError('Only the person who received a proposal can decide it, and only once.');
    const collection = p.getString('collection'), action = p.getString('action'), name = p.getString('targetName');
    p.set('note', String(body.note || '').slice(0, 500));
    if (body.accept !== true) { status = 'declined'; S.log(tx, me, 'proposals', p.id, 'decline', name); }
    else {
      const sent = JSON.parse(p.getString('data') || '{}');
      let target = null;
      if (action !== 'create') { try { target = tx.findRecordById(collection, p.getString('targetId')); } catch (_) { target = null; } }
      if (action !== 'create' && (!target || target.getString('owner') !== me)) { status = 'failed'; p.set('note', 'The item no longer exists.'); }
      else if (action === 'delete') { tx.delete(target); status = 'accepted'; S.log(tx, me, collection, target.id, 'accept-delete', name); }
      else {
        const { data, errors } = S.rules.clean(collection, sent, action === 'update');
        if (errors.length) throw new BadRequestError(errors[0].message);
        let changes = {};
        if (action === 'create') { target = new Record(tx.findCollectionByNameOrId(collection)); target.set('owner', me); target.set('space', 'personal'); }
        else changes = S.rules.changesBetween(collection, S.plain(target, collection), data);
        S.put(target, data); tx.save(target); p.set('targetId', target.id); status = 'accepted';
        S.log(tx, me, collection, target.id, 'accept', S.rules.nameOf(collection, S.plain(target, collection)), changes);
      }
    }
    p.set('status', status); tx.save(p);
  });
  return e.json(200, { status: status });
}, $apis.requireAuth('users'));

// ---------- first setup and the second person ----------
routerAdd('POST', '/api/founder/setup', (e) => {
  const S = require(`${__hooks}/server.js`), body = e.requestInfo().body, key = $os.getenv('FOUNDER_SETUP_KEY');
  if (!key || !$security.equal(String(body.key || ''), key)) throw new ForbiddenError('This setup address is not valid. Use the one printed in the terminal.');
  const people = body.people || [], company = String(body.company || '').trim().slice(0, 80);
  if (!company) throw new BadRequestError('Write a name for the company.');
  if (people.length < 1 || people.length > 2) throw new BadRequestError('One or two people.');
  if (!/^[A-Z]{3}$/.test(String(body.currency || ''))) throw new BadRequestError('Choose a currency.');
  if (people.length === 2 && String(people[0].email).trim().toLowerCase() === String(people[1].email).trim().toLowerCase()) throw new BadRequestError('The two people need two different emails.');
  $app.runInTransaction((tx) => {
    if (tx.countRecords('users') > 0) throw new ForbiddenError('The setup is already done. Sign in instead.');
    S.person(tx, people[0], 'a');
    if (people[1]) S.person(tx, people[1], 'b');
    const workspace = new Record(tx.findCollectionByNameOrId('workspace'));
    S.put(workspace, { name: company, currency: body.currency, withPartner: people.length === 2, modules: {} });
    tx.save(workspace);
  });
  return e.json(200, { ok: true });
});

routerAdd('POST', '/api/founder/partner', (e) => {
  const S = require(`${__hooks}/server.js`), body = e.requestInfo().body;
  $app.runInTransaction((tx) => {
    if (tx.countRecords('users') !== 1) throw new BadRequestError('This dashboard already has two people.');
    if (String(body.email || '').trim().toLowerCase() === e.auth.email().toLowerCase()) throw new BadRequestError('Your partner needs a different email.');
    S.person(tx, body, e.auth.getString('side') === 'a' ? 'b' : 'a');
    const workspace = tx.findRecordsByFilter('workspace', "id != ''", '', 1, 0)[0];
    workspace.set('withPartner', true); tx.save(workspace);
  });
  return e.json(200, { ok: true });
}, $apis.requireAuth('users'));

// The page asks for config.json. Here it also learns that there is a server, and whether the setup is still to do.
routerAdd('GET', '/config.json', (e) => {
  const own = $os.getenv('FOUNDER_CONFIG'), config = JSON.parse(toString($os.readFile(own || `${__hooks}/../../web/config.json`)));
  config.backend = 'pocketbase';
  config.setupNeeded = $app.countRecords('users') === 0;
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, config);
});

// Other sites cannot put the dashboard in a frame, unless you name them with --allow-frame.
routerUse((e) => {
  const path = e.request.url.path;
  if (path.indexOf('/api/') !== 0 && path.indexOf('/_/') !== 0) {
    e.response.header().set('Content-Security-Policy', `frame-ancestors 'self' ${$os.getenv('FOUNDER_FRAMES')}`.trim());
    if ($os.getenv('FOUNDER_FRAMES')) e.response.header().del('X-Frame-Options');
    e.response.header().set('Referrer-Policy', 'same-origin');
    if (path.indexOf('/fonts/') !== 0) e.response.header().set('Cache-Control', 'no-cache');
  }
  return e.next();
});

// founder-dashboard password EMAIL: a new password when someone forgot theirs. No email server is needed.
$app.rootCmd.addCommand(new Command({
  use: 'founder-password',
  run: (_, args) => {
    const user = $app.findAuthRecordByEmail('users', args[0]);
    user.setPassword($os.getenv('FOUNDER_NEW_PASSWORD')); user.refreshTokenKey();
    $app.save(user);
  },
}));
