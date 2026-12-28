# Install it for real

## On your computer

```bash
npx github:pietrolizziodev/founder-dashboard start --data ./my-company
```

Everything is in the folder you name: accounts, records, activity log. Start it again with the same folder and you find what you left.

| Option | What it does |
|---|---|
| `--data ./my-company` | Where the database lives. Without it: `./founder-dashboard-data` |
| `--port 8090` | The port |
| `--host 0.0.0.0` | Devices on your network can connect. The traffic is not encrypted: use it only at home or in the office |
| `--config ./config.json` | Your own list of [modules](EXTEND.md#add-a-module) |
| `--allow-frame https://your.site` | That site can show the dashboard in a frame |

## On a server, for two people

You need a small Linux server, Node.js 20 or newer and a domain that points to it. Leave the dashboard on `127.0.0.1` and put a web server with HTTPS in front of it. With [Caddy](https://caddyserver.com) this is enough:

```
dashboard.example.com {
  reverse_proxy 127.0.0.1:8090 {
    transport http {
      read_timeout 360s
    }
  }
}
```

To keep it running after a restart, install it in a folder and let systemd start it:

```bash
sudo useradd --system --create-home --home-dir /opt/founder founder
sudo -u founder git clone https://github.com/pietrolizziodev/founder-dashboard /opt/founder/app
```

`/etc/systemd/system/founder-dashboard.service`:

```ini
[Unit]
Description=Founder Dashboard
After=network-online.target
Wants=network-online.target

[Service]
User=founder
WorkingDirectory=/opt/founder
ExecStart=/usr/bin/node app/bin/founder-dashboard.mjs start --data /opt/founder/data
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now founder-dashboard
sudo journalctl -u founder-dashboard   # the setup address is here
```

In the setup address, replace `http://127.0.0.1:8090` with your domain and keep the rest. The Caddy part comes from the PocketBase documentation, the rest from systemd. I have tried the commands of the dashboard, not a whole server.

Behind a web server every visitor seems to come from the same address, so the limit of 10 sign-ins a minute counts for everyone together. PocketBase can read the real address: turn on "IP proxy headers" in its panel.

## Someone forgot the password

No email server is needed. Where the data is:

```bash
npx github:pietrolizziodev/founder-dashboard password nora@example.com --data ./my-company
```

It prints a new password. Whoever was signed in with the old one is signed out.

## Backup

Stop the dashboard and copy the data folder. To go back, put the copy in its place. "Download everything" in Settings gives you a JSON file to read or move elsewhere. It is not a backup: it cannot be loaded back.

## The database panel

PocketBase has its own panel at `/_/`. Nobody has its password until you ask for one:

```bash
npx github:pietrolizziodev/founder-dashboard admin you@example.com --data ./my-company
```

That account can change anything, past every rule of the dashboard.
