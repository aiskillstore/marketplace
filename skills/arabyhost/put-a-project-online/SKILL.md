---
name: put-a-project-online
description: Take a finished project from a computer or a Git repository to a working website on shared or cPanel hosting, with its database, PHP version, scheduled tasks and HTTPS. Use when someone asks to deploy, publish, upload or host a site or app built with PHP, Laravel, WordPress, React, Vue, Astro, Next.js static export or plain HTML, including projects built with an AI coding tool. Uses the ArabyHost MCP server when it is connected.
---

# Put a project online

## 1. Know what you are deploying

Read the project before touching the server.

| Found in the project | It is | What goes on the server |
|---|---|---|
| `composer.json` with `laravel/framework` | Laravel | The app outside the web folder, its `public` folder as the web root |
| `wp-config-sample.php`, or `wp-content` | WordPress | WordPress files and the database |
| `package.json` with a `build` script and no server | Static site (React, Vue, Astro, Vite) | The build output only: `dist`, `build` or `out` |
| `package.json` with a server (`next start`, Express) | Node.js app | Needs a host with Node.js and a running process |
| `requirements.txt`, `manage.py`, `app.py` | Python app | Needs a host with Python and a running process |
| `.php` files alone | Plain PHP | The files as they are |
| `index.html` alone | Static page | The files as they are |

Say so at once if the host cannot run it. Shared hosting usually serves PHP and static files. At ArabyHost, Node.js and Python run on the [AI plans](https://arabyhost.com/en/ai-hosting/), which include SSH.

## 2. Build it here, not there

- Run the build and the tests on the computer first. Do not upload `node_modules`, `.git`, tests or a local `.env`.
- Static sites under a folder such as `/app/` need that base path set before the build.
- For Laravel, install without development packages: `composer install --no-dev --optimize-autoloader`.

## 3. Prepare the place

1. `list_sites`: choose the domain and its folder together with the person. A new address needs `create_subdomain` or `add_domain`.
2. Look at what is in the folder already. If a site lives there, stop and ask. Never write over it.
3. `create_database` when the project needs one. Give it `env_path`, so the details go straight into the site's `.env` and never appear in the chat.
4. `set_php_version` and `set_php_settings` to what `composer.json` or the documentation asks for.

## 4. Move the files

- From Git: `deploy_from_git`. From this computer: `write_file`, a folder at a time.
- Upload a large project as one archive and unpack it there. Thousands of small files over FTP fail halfway.
- Laravel: point the domain at `public`. If the host only offers `public_html`, keep the app in a folder beside it and put the contents of `public` inside it, with the two paths in `index.php` corrected. The `.env` file must never be reachable from the web.

## 5. Finish the setup

- Production values: `APP_ENV=production`, `APP_DEBUG=false`, the real address in `APP_URL`, and a new application key.
- Run migrations once. Never run a command that drops tables on a database that has data.
- `add_cron_job` for a scheduler. Laravel needs one line a minute: `php artisan schedule:run`.
- `check_ssl`, then `set_https_redirect` once the certificate is valid.

## 6. Prove it works

Open the home page and two inner pages with `check_site`, submit one form, and look at `read_error_log`. Open `/.env` and `/.git/config` in the browser: both must be refused.

Then tell the person the address, what was created (database, cron line, subdomain), and what they must keep.
