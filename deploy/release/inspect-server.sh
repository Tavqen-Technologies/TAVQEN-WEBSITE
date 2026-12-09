#!/usr/bin/env bash
# READ-ONLY inspection of the EC2 server before the first deployment. Changes nothing.
# Run from your machine:  ssh -i tavqenkey.pem ubuntu@<server-ip> 'bash -s' < deploy/release/inspect-server.sh
# Prints no file contents from /etc/*secret*, .env files or keys: only presence, versions and status.
set -u
h() { printf '\n===== %s\n' "$*"; }
try() { "$@" 2>&1 || true; }

h "OS";            try lsb_release -ds; uname -r; try cat /etc/os-release | grep -E '^(VERSION_ID|PRETTY_NAME)='
h "Uptime/CPU";    uptime; nproc
h "Memory";        free -h
h "Swap";          try swapon --show
h "Disk";          df -hT -x tmpfs -x devtmpfs -x squashfs
h "Block devices"; try lsblk -o NAME,SIZE,TYPE,MOUNTPOINT
h "Timezone/NTP";  try timedatectl | grep -E 'Time zone|synchronized'
h "Listening ports"; try sudo -n ss -tlnp || ss -tln
h "Firewall (ufw)";  try sudo -n ufw status verbose
h "Running services (filtered)"; systemctl list-units --type=service --state=running --no-pager | grep -Ei 'nginx|apache|gunicorn|uwsgi|tavqen|postgres|mysql|mariadb|redis|docker|node|pm2|certbot' || echo "none of interest"
h "Timers";        systemctl list-timers --no-pager | grep -Ei 'tavqen|certbot|backup' || echo "none of interest"
h "Nginx";         try nginx -v; ls -l /etc/nginx/sites-enabled/ 2>/dev/null; try sudo -n nginx -t
h "Certificates";  try sudo -n ls /etc/letsencrypt/live/
h "Python";        try python3 --version; try python3 -c 'import venv; print("venv ok")'; dpkg -l python3-venv 2>/dev/null | grep -E '^ii' || echo "python3-venv not installed"
h "Node.js";       try node --version; try npm --version
h "SQLite/Git";    try sqlite3 --version; try git --version
h "Databases";     for s in postgresql mysql mariadb redis-server; do systemctl is-active --quiet "$s" 2>/dev/null && echo "$s: active"; done; echo "(none listed = none running)"
h "Existing app directories"; for d in /var/www /var/www/tavqen /srv /srv/tavqen /opt /home/ubuntu; do [ -e "$d" ] && { echo "--- $d"; ls -la "$d" 2>/dev/null | head -20; }; done
h "Existing tavqen user/units"; id tavqen 2>&1; ls /etc/systemd/system | grep -i tavqen || echo "no tavqen units"
h "Git checkouts under /var/www /srv /opt /home"; sudo -n find /var/www /srv /opt /home -maxdepth 4 -name .git -type d 2>/dev/null | head || true
h "Docker";        try docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | head
h "Pending updates"; try apt list --upgradable 2>/dev/null | wc -l
h "Unattended upgrades"; dpkg -l unattended-upgrades 2>/dev/null | grep -E '^ii' || echo "not installed"
h "AWS instance metadata (type/AZ, IMDSv2)"
TOKEN=$(curl -s -m 2 -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' || true)
for k in instance-type placement/availability-zone public-ipv4 iam/info; do
  printf '%s: ' "$k"; curl -s -m 2 -H "X-aws-ec2-metadata-token: $TOKEN" "http://169.254.169.254/latest/meta-data/$k" | grep -vE '"(AccessKeyId|SecretAccessKey|Token)"' | head -3; echo
done
echo; echo "Inspection finished; nothing was changed."
