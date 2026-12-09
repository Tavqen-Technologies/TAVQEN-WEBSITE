# Tavqen production deployment runbook (Git-based, release layout)

Every step marked **[APPROVAL]** changes something outside this laptop (Git history, GitHub, AWS, DNS,
the production database or service) and runs only after the owner approves it explicitly.
`<…>` marks values supplied at the time. No secret is ever pasted into Git, chat or this file.

```
/var/www/tavqen/
├── repo.git/                 bare mirror of GitHub (read-only deploy key)
├── releases/release-NNN/     exported commit + own venv + website/dist + backend/staticfiles
│                             backend/.env -> /var/www/tavqen/shared/.env
├── shared/
│   ├── .env                  600, tavqen
│   ├── data/db.sqlite3       700 dir
│   ├── media/                750 (nginx reads via the tavqen group)
│   ├── private_media/        700 (never served)
│   ├── backups/ logs/ cache/ 700
└── current -> releases/release-NNN
```

Requirements: Ubuntu **24.04 LTS or newer** (Django 6 needs Python ≥ 3.12), Node.js 24 LTS, 2 GB RAM
(or 1 GB + 2 GB swap for the frontend build), ~10 GB free disk.

---

## Phase A: remove the SQLite backup from Git history  [APPROVAL: history rewrite + force-push]

Why: `backend/db.sqlite3.backup-2026-11-23-before-section-products` (blob `94310897`) has been on GitHub
`main` since commit `9e20eef`, and is still tracked in every local branch. It holds 2 user accounts
(password hashes), 3 session rows and 2 project inquiries with personal data.

A1. Full safety copy of the working folder (keeps all uncommitted work and local backups):
```powershell
robocopy "D:\Tavqen_Website\tevqen_website\TAVQEN-WEBSITE" "D:\Tavqen_Website\SAFETY-COPY-2026-12-09" /E /COPY:DAT /R:1 /W:1
```

A2. Stop tracking the file in the working repository (index only; the file stays on disk and is ignored):
```bash
git rm --cached backend/db.sqlite3.backup-2026-11-23-before-section-products
```

A3. Rewrite in a separate mirror, never in the working folder:
```bash
pip install git-filter-repo
git clone --mirror "D:/Tavqen_Website/tevqen_website/TAVQEN-WEBSITE" "D:/Tavqen_Website/rewrite.git"
cd "D:/Tavqen_Website/rewrite.git"
git filter-repo --invert-paths --path-glob 'backend/db.sqlite3*' --path-glob '*.sqlite3' --path-glob '*.sqlite3.*'
# verify: all three must print nothing / "missing"
git log --all --oneline -- 'backend/db.sqlite3*'
git rev-list --all --objects | grep -i sqlite
git cat-file -e 94310897ee1b512c27daee91a0310e8ad0783c0a 2>/dev/null && echo PRESENT || echo missing
cat filter-repo/commit-map        # old -> new commit ids
```

A4. **[APPROVAL]** Replace GitHub `main` (fails safely if anyone pushed since `9e20eef`):
```bash
git remote add origin https://github.com/Tavqen-Technologies/TAVQEN-WEBSITE.git
git push --force-with-lease=main:9e20eef origin main
```

A5. Move the working folder onto the rewritten history without losing uncommitted work
(trees are identical apart from the removed file, so modified files carry over):
```bash
cd "D:/Tavqen_Website/tevqen_website/TAVQEN-WEBSITE"
git fetch "D:/Tavqen_Website/rewrite.git" "+refs/heads/*:refs/rewritten/*"
git switch -c redesign/phase-3-clean refs/rewritten/redesign/phase-3
git status   # same 104 modified + untracked files as before
```
Old local branches (`redesign/phase-3`, `baseline/pre-redesign`, local `main`) still contain the blob.
**[APPROVAL]** once the new branch is verified: delete them, then
`git reflog expire --expire=now --all && git gc --prune=now`.

A6. After the push:
- Ask GitHub Support to purge cached views of the old commit `9e20eef` (it stays reachable by URL until
  GitHub garbage-collects it).
- Ask all 8 collaborators to delete their clones and re-clone. Anyone who cloned before still has the file;
  a rewrite cannot recall copies.
- Treat the data as exposed: change the passwords of both accounts in that backup (and anywhere they were
  reused). The 3 sessions were signed with the development key and are useless against production.
  Decide whether the 2 inquiry contacts need to be told.

## Phase B: release commit  [APPROVAL: commits and push]

1. Commit the current work on `redesign/phase-3-clean` (proposed grouping in the report).
2. Push it and merge into `main` via a pull request.
3. Create the approved deployment branch and tag at the exact reviewed commit:
```bash
git push origin <approved-sha>:refs/heads/production
git tag -a release-001 <approved-sha> -m "Production release 001" && git push origin release-001
```
Only commits reachable from `production` can be deployed (`tavqen-release prepare` checks this).
GitHub branch protection is not available on this plan, so only admins should move `production`, and only
by fast-forward.

## Phase C: inspect the server (read-only)

```bash
ssh -i <path>/tavqenkey.pem ubuntu@<server-ip> 'bash -s' < deploy/release/inspect-server.sh > server-inspection.txt
```

## Phase D: one-time server setup  [APPROVAL: changes the server]

```bash
sudo apt update && sudo apt install -y python3-venv python3-pip nginx sqlite3 git curl certbot python3-certbot-nginx
# Node.js 24 LTS (NodeSource), then: node --version
sudo adduser --system --group --home /var/lib/tavqen --shell /bin/bash tavqen
sudo usermod -aG tavqen www-data                       # nginx reads releases + media through the group
sudo mkdir -p /var/www/tavqen/releases /var/www/tavqen/shared/{data,media,private_media,backups,logs,cache}
sudo chown -R tavqen:tavqen /var/www/tavqen
sudo chmod 750 /var/www/tavqen /var/www/tavqen/releases /var/www/tavqen/shared /var/www/tavqen/shared/media
sudo chmod 700 /var/www/tavqen/shared/{data,private_media,backups,logs,cache}
```

Read-only GitHub deploy key (generated on the server; the EC2 key never leaves your laptop):
```bash
sudo -u tavqen -H bash -c 'install -d -m 700 ~/.ssh &&
  ssh-keygen -t ed25519 -N "" -C "tavqen-ec2 deploy (read-only)" -f ~/.ssh/github_deploy &&
  printf "Host github-tavqen\n  HostName github.com\n  User git\n  IdentityFile ~/.ssh/github_deploy\n  IdentitiesOnly yes\n" > ~/.ssh/config &&
  chmod 600 ~/.ssh/config && ssh-keyscan -t ed25519 github.com > ~/.ssh/known_hosts && ssh-keygen -lf ~/.ssh/known_hosts'
# compare the fingerprint with https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
sudo cat /var/lib/tavqen/.ssh/github_deploy.pub   # public half only
```
**[APPROVAL: GitHub change]** Repo → Settings → Deploy keys → Add key, **"Allow write access" unchecked**
(or `gh repo deploy-key add github_deploy.pub -R Tavqen-Technologies/TAVQEN-WEBSITE --title tavqen-ec2`).
```bash
sudo -u tavqen -H git clone --mirror git@github-tavqen:Tavqen-Technologies/TAVQEN-WEBSITE.git /var/www/tavqen/repo.git
sudo -u tavqen -H git --git-dir=/var/www/tavqen/repo.git show <approved-sha>:deploy/release/release.sh > /tmp/tavqen-release
sudo install -m 755 -o root -g root /tmp/tavqen-release /usr/local/bin/tavqen-release
sudo -u tavqen -H git --git-dir=/var/www/tavqen/repo.git show <approved-sha>:deploy/release/sudoers-tavqen > /tmp/sudoers-tavqen
sudo visudo -cf /tmp/sudoers-tavqen && sudo install -m 440 /tmp/sudoers-tavqen /etc/sudoers.d/tavqen
```

Production configuration (edited on the server; never copied through Git):
```bash
sudo -u tavqen -H git --git-dir=/var/www/tavqen/repo.git show <approved-sha>:deploy/release/env.production.template > /tmp/env.tpl
sudo install -m 600 -o tavqen -g tavqen /tmp/env.tpl /var/www/tavqen/shared/.env
sudo -u tavqen -H nano /var/www/tavqen/shared/.env    # domain, generated secret key, email when ready
```

## Phase E: first release

```bash
sudo -u tavqen -H tavqen-release prepare <approved-sha>     # builds release-001, smoke-tests a DB copy
```
Install services and nginx from that release (the services are not started yet):
```bash
R=/var/www/tavqen/releases/release-001
sudo cp $R/deploy/release/systemd/tavqen{,-crm,-backup}.service $R/deploy/systemd/tavqen-{crm,backup}.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable tavqen
sudo cp $R/deploy/nginx/tavqen-proxy.conf /etc/nginx/snippets/
sudo cp $R/deploy/release/nginx/tavqen.conf /etc/nginx/sites-available/tavqen
sudo sed -i 's/example\.com/<domain>/g' /etc/nginx/sites-available/tavqen
```
**[APPROVAL: production migrations + start]**
```bash
sudo -u tavqen -H tavqen-release activate release-001 --migrate     # asks you to type release-001
```
Initial data (decision pending, see report): either `seed_site` + `create_admin` on an empty database,
or a sanitised copy of the local CMS content plus media.

**[APPROVAL: DNS]** A records for `<domain>` and `www` → Elastic IP. Then HTTPS:
```bash
sudo mkdir -p /var/www/certbot
sudo certbot certonly --webroot -w /var/www/certbot -d <domain> -d www.<domain>   # with the 443 blocks temporarily disabled, or --standalone before nginx
sudo ln -s /etc/nginx/sites-available/tavqen /etc/nginx/sites-enabled/ && sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl enable --now tavqen-backup.timer tavqen-crm.timer
```

## Every later release

```bash
sudo -u tavqen -H tavqen-release prepare <approved-sha>          # production untouched
sudo -u tavqen -H tavqen-release activate release-NNN [--migrate]
sudo -u tavqen -H tavqen-release list
```
`activate`: re-checks migrations → requires `--migrate` if any → typed confirmation → backup →
migrate → atomic `current` switch → restart → health check (`/api/v1/health/`, `/`, `/api/v1/site-settings/`)
→ automatic switch back if unhealthy. A restart drops in-flight requests for ~2–3 seconds.

## Rollback

```bash
sudo -u tavqen -H tavqen-release rollback              # to the previous release
sudo -u tavqen -H tavqen-release rollback release-00N  # to a specific kept release
```
Code, frontend and static files roll back together. The database is not rolled back: migrations here only
add tables and columns, so older code runs on the newer schema. If the data itself is wrong, restore the
pre-deploy backup (keeps a copy of the replaced database; loses anything entered since):
```bash
sudo -u tavqen -H env SQLITE_PATH=/var/www/tavqen/shared/data/db.sqlite3 \
  /var/www/tavqen/current/deploy/scripts/restore.sh /var/www/tavqen/shared/backups/db/<file>.sqlite3.gz
```

## Backups

Nightly (`tavqen-backup.timer`, ~02:30): consistent SQLite online backup with integrity check plus an
archive of media and private media, 14 kept, in `shared/backups`. Every `activate` also takes one.
These stay on the same disk: also copy them off the server (S3 bucket with an instance role, or EBS
snapshots via Data Lifecycle Manager) **[APPROVAL: AWS change]**, and test a restore before launch.
