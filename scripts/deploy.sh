#!/usr/bin/env bash
# Lädt dist/ per FTPS auf den Webspace. Zugangsdaten aus ftp.txt (nicht im Repo):
#   HOST=…  USR=…  PSW=…   optional: FTP_HOST=… (Servername mit passendem TLS-Zertifikat)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f ftp.txt ] || { echo "ftp.txt fehlt"; exit 1; }
get() { sed -n "s/^$1=//p" ftp.txt | tr -d '\r'; }
HOST=$(get FTP_HOST); [ -n "$HOST" ] || HOST=$(get HOST)
NETRC=$(mktemp); trap 'rm -f "$NETRC"' EXIT
printf 'machine %s login %s password %s\n' "$HOST" "$(get USR)" "$(get PSW)" > "$NETRC"
npm run -s build
cd dist
# Assets zuerst, index.html zuletzt – so sehen Besucher nie eine halb hochgeladene Version
find . -type f ! -name index.html | sed 's#^\./##' | sort | while read -r f; do
  curl -sS --netrc-file "$NETRC" --ssl-reqd --ftp-create-dirs -T "$f" "ftp://$HOST/$f" && echo "OK  $f"
done
curl -sS --netrc-file "$NETRC" --ssl-reqd -T index.html "ftp://$HOST/index.html" && echo "OK  index.html"
