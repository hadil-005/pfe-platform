# Deployment guide (one Linux server, Docker)

## What you need
- A server (Ubuntu 24.04 LTS), 4 GB of RAM minimum (the antivirus alone needs about 1.5 GB), 2 CPUs, 40 GB of disk.
- A domain name whose "A" record points to the server (for example pfe.univ-xyz.dz).
- An SMTP account to send e-mails (ask the university's IT department).
- Ports 80 and 443 open to the internet. NOTHING else (see step 2).

## 1. Prepare the server (once)
    sudo apt update && sudo apt -y upgrade
    sudo apt -y install unattended-upgrades ufw git
    curl -fsSL https://get.docker.com | sudo sh
    sudo usermod -aG docker $USER      # then log out and in again

## 2. Firewall: SSH, HTTP and HTTPS only
    sudo ufw default deny incoming
    sudo ufw allow OpenSSH
    sudo ufw allow 80/tcp
    sudo ufw allow 443/tcp
    sudo ufw allow 443/udp
    sudo ufw enable
(Also: log in by SSH key only, and disable the password login in /etc/ssh/sshd_config.)

## 3. Get the code and the settings
    sudo mkdir -p /opt/pfe && sudo chown $USER /opt/pfe
    git clone <your repository> /opt/pfe && cd /opt/pfe
    cp .env.example .env && chmod 600 .env
Edit .env. Generate each secret with:
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
(on the server without Node: `openssl rand -hex 32`).

## 4. First start
    docker compose up -d --build mongo clamav        # the antivirus needs a few minutes to load
    docker compose ps                                # wait until both say "healthy"
    docker compose --profile tools run --rm migrate  # creates the collections and indexes
    docker compose up -d --build api web
    docker compose logs api | head -20               # must show [SERVER] Listening, and no [CONFIG ERROR]

## 5. Create the first administrator
    docker compose run --rm api npm run create-admin -- --email admin@univ-xyz.dz
(You type the password twice, hidden.)

## 6. Load the real lists
Put etudiants.csv and enseignants.csv (templates in docs/templates) in /opt/pfe/imports, then:
    docker compose run --rm -v "$PWD/imports:/imports:ro" api npm run import:records -- --students /imports/etudiants.csv --teachers /imports/enseignants.csv
Read the report. Fix the files until there is no error, then add --apply. Delete the files afterwards.
Then, in the application: Comptes > Créer les comptes manquants > Envoyer les liens d'activation.

## 7. Check
    curl -I https://pfe.univ-xyz.dz                  # 200, Strict-Transport-Security, Content-Security-Policy
    curl -I https://pfe.univ-xyz.dz/api/health       # 200, Cache-Control: no-store
- https://www.ssllabs.com/ssltest/ : grade A or A+
- https://securityheaders.com/ : grade A
- docker compose exec api npm run mail:test -- you@example.com

## 8. Backups
    chmod +x ops/*.sh
    crontab -e     ->   15 2 * * * cd /opt/pfe && ./ops/backup.sh >> backups/backup.log 2>&1
Copy /opt/pfe/backups to another machine every day (rsync, rclone...).
REHEARSE ./ops/restore.sh on a test machine at least once.

## 9. Updating
    cd /opt/pfe && git pull
    docker compose build
    docker compose --profile tools run --rm migrate
    docker compose up -d
    docker compose logs -f api               # watch for [CONFIG ERROR] or [DB] errors
Roll back: git checkout <previous version>, build, up -d (the data is untouched; restore only if the data is damaged).

## 10. Watching it
- docker compose ps  (every service "healthy")
- docker compose logs --tail 100 api
- An external uptime monitor on https://<domain>/api/health
- Monthly: docker compose pull && docker compose up -d (updates MongoDB, Caddy, ClamAV), then npm audit in both folders.
- Changing a database password later: change it in MongoDB first (docker compose exec mongo mongosh), then in .env, then docker compose up -d.