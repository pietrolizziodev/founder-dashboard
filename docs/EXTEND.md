# Extend it

## Add a module

A module is any page, shown in a frame when you open it. Copy [web/config.json](../web/config.json), change the list and start with `--config ./config.json`. If you host the `web` folder yourself, change the file in place.

```json
{ "modules": [
  { "id": "sales", "name": "Sales report", "icon": "finance", "url": "https://reports.example.com/sales", "about": "Updated every night." }
] }
```

- `url`: an address relative to the dashboard, an `https` one, or `http://localhost`. The other page must allow frames.
- `icon`: a name from [icons.js](../web/app/ui/icons.js). Without it you get four small squares.
- `theme`: how the page takes light and dark in its address. `{ "name": "theme", "light": "day", "dark": "night" }` adds `?theme=day` or `?theme=night`.
- `partner`: `true` hides it when you work alone.

A module on another address cannot read the dashboard. One you copy inside `web/modules` can, because the browser sees one site: add only pages you trust.

The bundled ones take your data like this:

| Module | Your data |
|---|---|
| Agent office | Add `?source=https://your.server/agents.json` to its `url`. The [format is here](https://github.com/pietrolizziodev/agent-office-3d#use-it-in-your-page) |
| Second brain, Shared brain | The button at the top opens your notes in the page, without uploading them |
| Live globe | Nothing to connect |

## Write from n8n or a script

Sign in as one of the two people, then write. The reply to the first call has the `token` for the second:

```bash
curl -X POST http://127.0.0.1:8090/api/collections/users/auth-with-password \
  -H "Content-Type: application/json" \
  -d '{"identity": "nora@example.com", "password": "..."}'

curl -X POST http://127.0.0.1:8090/api/collections/transactions/records \
  -H "Content-Type: application/json" -H "Authorization: TOKEN" \
  -d '{"space": "shared", "type": "in", "amount": 125000, "date": "2026-12-28", "description": "Invoice 41"}'
```

Amounts are whole numbers in the smallest unit: 1,250.00 is `125000`. The fields of `tasks`, `projects`, `goals`, `events`, `transactions`, `clients` and `notes` are at the top of [rules.js](../web/app/core/rules.js). What you write appears on both screens without reloading.

## Use another database

The pages talk to a store, an object with these functions: `session`, `list`, `create`, `createMany`, `update`, `remove`, `propose`, `decide`, `saveWorkspace`, `signIn`, `signOut` and `onChange`. [demo.js](../web/app/store/demo.js) is the shortest one to copy. Create yours in `start()` inside [main.js](../web/app/main.js).

[test/contract.mjs](../test/contract.mjs) says what a store has to do. Give it your store as seen by two people and run it: the demo and PocketBase pass the same list.
