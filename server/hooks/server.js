// Helpers for main.pb.js. PocketBase runs every handler on its own, so each one loads this file with require().
const rules = require(`${__hooks}/rules.js`);

// The fields of a record that people may write, as plain values.
function plain(record, collection) {
  const out = {};
  for (const field in rules.COLLECTIONS[collection]) {
    const type = rules.COLLECTIONS[collection][field].type;
    out[field] = type === 'whole' ? record.getInt(field) : type === 'yesno' ? record.getBool(field) : record.getString(field);
  }
  return out;
}

function log(app, actor, collection, recordId, action, name, changes) {
  const line = new Record(app.findCollectionByNameOrId('activity'));
  line.set('actor', actor || ''); line.set('collection', collection); line.set('recordId', recordId || ''); line.set('action', action);
  line.set('name', String(name || '').slice(0, 200)); line.set('changes', changes || {});
  app.save(line);
}

function refuse(errors) {
  const fields = {};
  errors.forEach((e) => { if (e.field) fields[e.field] = { code: 'invalid', message: e.message }; });
  throw new BadRequestError(errors[0].message || errors[0], fields);
}

// Only what was sent, because an edit carries only the changed fields.
function sent(e, collection) {
  const body = e.requestInfo().body, out = {};
  for (const field in rules.COLLECTIONS[collection]) if (Object.prototype.hasOwnProperty.call(body, field)) out[field] = body[field];
  return out;
}

function put(record, data) { for (const field in data) record.set(field, data[field]); }

function person(app, input, side) {
  const name = String(input.name || '').trim().slice(0, 60), email = String(input.email || '').trim(), password = String(input.password || '');
  if (!name) throw new BadRequestError(side === 'a' ? 'Write your name.' : 'Write the name of your partner.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestError(`The email of ${name} is not valid.`);
  if (password.length < 10) throw new BadRequestError(`The password of ${name} needs at least 10 characters.`);
  const user = new Record(app.findCollectionByNameOrId('users'));
  user.set('name', name); user.set('side', side); user.setEmail(email); user.setEmailVisibility(true); user.setVerified(true); user.setPassword(password);
  app.save(user);
  return user;
}

module.exports = { rules, plain, log, refuse, sent, put, person };
