import { LABELS } from '../core/rules.js';
import { describe, proposalTitle, show, whenText } from '../ui/words.js';

const STATE = { pending: ['Waiting', 'warn'], accepted: ['Accepted', 'good'], declined: ['Declined', 'bad'], failed: ['Not applied', 'bad'] };
const HIDDEN = ['periodKey', 'focus'];

export default {
  title: () => 'Proposals',
  state: () => ({ log: 12 }),
  view(app, state, set) {
    const { data, me, partner } = app, incoming = data.proposals.filter((p) => p.to === me.id && p.status === 'pending'), others = data.proposals.filter((p) => !incoming.includes(p));
    const decide = (p, accept) => () => app.run(() => app.store.decide(p.id, accept, document.getElementById(`note-${p.id}`)?.value || ''), accept ? 'Accepted and applied' : 'Declined');
    return {
      partner: partner.name,
      incoming: incoming.map((p) => {
        const target = p.targetId && data[p.collection].find((r) => r.id === p.targetId);
        const fields = p.action === 'delete' ? ['title', 'name', 'description'].filter((f) => target?.[f]) : Object.keys(p.data).filter((f) => !HIDDEN.includes(f) && (p.action === 'update' || (p.data[f] !== '' && p.data[f] !== 0)));
        return { id: p.id, title: proposalTitle(p), when: whenText(app, p.created), reason: p.reason, noteId: `note-${p.id}`, notePlaceholder: `A note for ${partner.name}, if you like`, gone: p.action !== 'create' && !target,
          lines: fields.map((f) => ({ name: LABELS[f], before: p.action === 'create' ? 'Does not exist' : show(app, p.collection, f, target?.[f]), after: p.action === 'delete' ? 'Deleted' : show(app, p.collection, f, p.data[f]) })), accept: decide(p, true), decline: decide(p, false) };
      }), noIncoming: !incoming.length,
      others: others.slice(0, 20).map((p) => ({ id: p.id, title: proposalTitle(p), side: app.sideOf(p.from), from: app.nameOf(p.from), note: p.note, state: STATE[p.status][0], tone: STATE[p.status][1] })), noOthers: !others.length,
      log: data.activity.slice(0, state.log).map((a) => describe(app, a)), moreLog: data.activity.length > state.log, showLog: () => set({ log: state.log + 25 }),
    };
  },
};
