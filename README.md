# Founder Dashboard

Money, clients, tasks and goals for a company run by two people. Each partner has their own things, both have the shared ones, and nobody changes the other's work without asking.

**[Open the demo](https://pietrolizziodev.github.io/founder-dashboard/)** with invented data, or run it on your computer:

```bash
npx github:pietrolizziodev/founder-dashboard
```

![The Today page: the week, what to do, what the partner asks, money and goals](docs/today.png)

The small circle next to every item says whose it is: left half, right half, or both.

## What it does

- **Today.** The week, what you chose to do, what is late, what your partner asks, how the month is going.
- **Finance.** Money in and out by month, by person and by category. You write it by hand or import a CSV from your bank. It never moves money.
- **Clients.** Who you are talking to, at which stage, and how much it is worth.
- **Proposals.** To change something that belongs to your partner, you propose it. They see the before and the after, and decide. Every change is in the log.
- **Partner.** What the other person is working on. If you work alone, switch it off.
- **Modules.** Four more pages that you can switch off: [an office with your AI agents](https://github.com/pietrolizziodev/agent-office-3d), [your notes in 3D](https://github.com/pietrolizziodev/second-brain-3d), [two sets of notes with bridges](https://github.com/pietrolizziodev/shared-brain-3d) and [a live globe](https://github.com/pietrolizziodev/live-earth-globe). They show their own demo data until you connect yours.

![A proposal: the due date now, the due date after, and the buttons to decline or accept](docs/proposal.png)

## Use it for your company

You need Node.js 20 or newer. This command starts the real one, with accounts and a database in a folder of yours:

```bash
npx github:pietrolizziodev/founder-dashboard start --data ./my-company
```

It prints an address. Open it, write the name of the company and create one or two accounts. That is all.

The first time it downloads [PocketBase](https://pocketbase.io), one 13 MB program that holds the server and the database, and checks its SHA-256 before using it. Only this computer can connect until you say otherwise. To put it on a server for both of you, with HTTPS and backups, read [docs/INSTALL.md](docs/INSTALL.md).

![Finance in the dark theme: money in and out over 12 months](docs/finance-dark.png)

## Put it in your own system

| You have | Do this |
|---|---|
| A bank, a spreadsheet, a CRM | Export a CSV and import it in Settings. Column names in English, Italian, German, French and Spanish are recognised, and rows already there are left out |
| n8n, Zapier or a script | Write to the [REST API](docs/EXTEND.md#write-from-n8n-or-a-script). The same checks apply |
| A page of your own to add | Put its address in `config.json`: it becomes a [module](docs/EXTEND.md#add-a-module) |
| A site where the dashboard should appear | Start it with `--allow-frame https://your.site` and use an `<iframe>` |
| Another database | Write [one file with 12 functions](docs/EXTEND.md#use-another-database). The tests tell you when it is right |
| Your own colors | Change [web/app/styles/tokens.css](web/app/styles/tokens.css) |

## How it is made

```mermaid
flowchart LR
  P[Pages<br/>HTML + values] --> S{Store}
  S --> D[Demo<br/>this browser]
  S --> B[PocketBase<br/>accounts, SQLite, live updates]
  R[rules.js<br/>one file] --> D
  R --> B
  M[Modules<br/>any page, in a frame] --> P
```

- **No framework and no build.** The `web` folder is the site. A template engine of about 120 lines changes only what is different on the page, so the field you are typing in keeps the cursor when your partner saves something.
- **The rules are written once.** What is valid, who may change what and how a proposal is applied are in [rules.js](web/app/core/rules.js). The demo runs that file and the server runs a copy, checked by the tests.
- **The server does not trust the page.** Ownership, spaces and proposals are checked again on the server. The tests also call the API directly and try to get around them.
- **Card and account numbers are not kept.** Bank exports often carry them. Only the last four digits are saved.
- **What I left out:** connecting to banks, because it means keeping someone's credentials, and more than two people, because proposals would need votes.

## A bug worth telling

The same list of tests runs against the demo and against the real server. The demo passed them all. On the server, a wrong password answered "It could not be saved. Try again." The message was right inside, but an outer function caught it and replaced it. The demo has no sign-in, so it could never show it.

## Limits

- One or two people, one company, one currency. Changing the currency does not convert the amounts.
- Both partners can read everything, personal things included. "Personal" means only you can change it.
- Times follow the time zone of each browser. Tasks and events do not repeat.
- No emails and no notifications outside the page.
- Tested in Chrome only. Firefox and Safari have not been tried.
- The four modules are examples. The dashboard does not send them your data.

## Tests

```bash
npm install
npx playwright install chromium   # or set CHROME_PATH to a Chrome you already have
npm test
```

They cover the rules, the figures, five shapes of bank and CRM exports, the real server started from an empty folder, and the pages in Chrome: four widths, both themes, text contrast, a phone, the dashboard inside another site, two people at once.

## Author

Pietro Lizzio, software developer: [LinkedIn](https://www.linkedin.com/in/pietrolizziodev). Built with Claude Code. Questions or problems: [open an issue](https://github.com/pietrolizziodev/founder-dashboard/issues).

[MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
