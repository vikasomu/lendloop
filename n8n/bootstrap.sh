#!/bin/sh
# Run from the repository root against a dedicated local Compose project.
set -eu
compose() { docker compose --env-file .env.automation "$@"; }
compose stop n8n
compose run --rm --entrypoint sh n8n -ec '
  n8n import:workflow --separate --input=/imports
  n8n publish:workflow --id=llErrorHandler01
  n8n publish:workflow --id=llNotification01
  n8n publish:workflow --id=llDailyReminder1
'
compose up -d
