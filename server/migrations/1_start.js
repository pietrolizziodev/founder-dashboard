/// <reference path="../pb_data/types.d.ts" />
// The tables and who may touch them.
// - Nobody can sign up. The first setup creates one or two people, with a one-time key.
// - Both partners read everything.
// - You create things as yourself, change your own and the shared ones, delete only your own.
// - Nobody can change the owner of something, or move it between personal and shared.
// - Proposals and the activity log are written only by the server.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users'), signedIn = "@request.auth.id != ''";
  unmarshal({
    listRule: signedIn, viewRule: signedIn, createRule: null, deleteRule: null, authRule: '',
    updateRule: "id = @request.auth.id && @request.body.side:isset = false && @request.body.email:isset = false && @request.body.verified:isset = false && @request.body.name:isset = false",
    passwordAuth: { enabled: true, identityFields: ['email'] }, oauth2: { enabled: false }, otp: { enabled: false }, mfa: { enabled: false },
    authAlert: { enabled: false }, authToken: { duration: 1209600 },
  }, users);
  users.fields.add(new SelectField({ name: 'side', maxSelect: 1, required: true, values: ['a', 'b'] }));
  users.fields.getByName('password').min = 10;
  users.addIndex('one_person_per_side', true, 'side', '');
  app.save(users);

  const dates = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }];
  const owned = [{ name: 'owner', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: false }, { name: 'space', type: 'select', required: true, maxSelect: 1, values: ['personal', 'shared'] }];
  const text = (name, max, required) => ({ name: name, type: 'text', max: max, required: Boolean(required) });
  const choice = (name, values) => ({ name: name, type: 'select', maxSelect: 1, required: true, values: values });
  const whole = (name) => ({ name: name, type: 'number', onlyInt: true, min: 0 });
  const table = (name, fields) => app.save(new Collection({
    type: 'base', name: name, fields: owned.concat(fields, dates), indexes: ['CREATE INDEX by_owner_' + name + ' ON ' + name + ' (owner, space)'],
    listRule: signedIn, viewRule: signedIn, createRule: signedIn,
    updateRule: signedIn + " && (owner = @request.auth.id || space = 'shared') && (@request.body.owner:isset = false || @request.body.owner = owner) && (@request.body.space:isset = false || @request.body.space = space)",
    deleteRule: signedIn + ' && owner = @request.auth.id',
  }));
  // Days are text ("2026-12-28"): a day must not move when the time zone changes. web/app/core/rules.js checks every value.
  table('tasks', [text('title', 300, true), text('notes', 5000), choice('status', ['todo', 'doing', 'done']), text('due', 10), text('focus', 10)]);
  table('projects', [text('title', 300, true), text('area', 200), choice('status', ['todo', 'doing', 'blocked', 'paused', 'done'])]);
  table('goals', [text('title', 300, true), choice('period', ['week', 'month']), text('periodKey', 10, true), whole('target'), whole('progress')]);
  table('events', [text('title', 300, true), text('start', 30, true), text('notes', 2000)]);
  table('transactions', [text('description', 300, true), whole('amount'), choice('type', ['in', 'out']), text('category', 100), text('date', 10, true), text('notes', 1000)]);
  table('clients', [text('name', 200, true), choice('status', ['lead', 'contacted', 'call', 'quote', 'client', 'lost']), text('contact', 200), whole('value'), text('notes', 2000)]);
  table('notes', [text('text', 2000, true), { name: 'done', type: 'bool' }]);

  app.save(new Collection({
    type: 'base', name: 'proposals', listRule: signedIn, viewRule: signedIn, createRule: null, updateRule: null, deleteRule: null, indexes: [],
    fields: [
      { name: 'from', type: 'relation', required: true, maxSelect: 1, collectionId: users.id }, { name: 'to', type: 'relation', required: true, maxSelect: 1, collectionId: users.id },
      text('collection', 40, true), choice('action', ['create', 'update', 'delete']), text('targetId', 20), text('targetName', 200), { name: 'data', type: 'json', maxSize: 20000 },
      text('reason', 1000), choice('status', ['pending', 'accepted', 'declined', 'failed']), text('note', 500),
    ].concat(dates),
  }));
  app.save(new Collection({
    type: 'base', name: 'activity', listRule: signedIn, viewRule: signedIn, createRule: null, updateRule: null, deleteRule: null, indexes: ['CREATE INDEX activity_by_date ON activity (created)'],
    fields: [{ name: 'actor', type: 'relation', maxSelect: 1, collectionId: users.id }, text('collection', 40, true), text('recordId', 20), text('action', 30, true), text('name', 200), { name: 'changes', type: 'json', maxSize: 60000 }].concat(dates),
  }));
  app.save(new Collection({
    type: 'base', name: 'workspace', listRule: signedIn, viewRule: signedIn, createRule: null, updateRule: signedIn, deleteRule: null, indexes: [],
    fields: [text('name', 80, true), text('currency', 3, true), { name: 'withPartner', type: 'bool' }, { name: 'modules', type: 'json', maxSize: 5000 }].concat(dates),
  }));

  const settings = app.settings();
  settings.meta.appName = 'Founder Dashboard';
  settings.logs.maxDays = 7;
  settings.logs.logIP = false;
  settings.rateLimits.enabled = true;
  settings.rateLimits.rules = [
    { label: '*:auth', audience: '', duration: 60, maxRequests: 10 },
    { label: 'POST /api/founder/setup', audience: '', duration: 60, maxRequests: 10 },
    { label: '/api/', audience: '', duration: 10, maxRequests: 400 },
  ];
  app.save(settings);
}, () => { throw new Error('This is the first step. To start over, delete the data folder.'); });
