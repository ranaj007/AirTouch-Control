#!/bin/bash
# Rebuild the Docker image from the current checkout and relaunch the live
# container on port 5000. Skips the rebuild when HEAD is unchanged since the
# last deploy and the working tree is clean, unless --force is given.
# Run automatically by the T3 Code "Deploy" project script when a turn settles.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

MARKER="$(git rev-parse --git-common-dir)/airtouch-last-deploy"
HEAD_SHA="$(git rev-parse HEAD)"
BRANCH="$(git branch --show-current)"

if [ "${1:-}" != "--force" ] && [ -f "$MARKER" ] \
   && [ "$(cat "$MARKER")" = "$HEAD_SHA" ] \
   && [ -z "$(git status --porcelain)" ]; then
  echo "Deploy: $BRANCH @ ${HEAD_SHA:0:7} is already live, nothing to do."
  exit 0
fi

echo "Deploy: building $BRANCH @ ${HEAD_SHA:0:7}..."
./build_docker.sh
docker compose up -d --force-recreate
echo "$HEAD_SHA" > "$MARKER"
echo "Deploy: $BRANCH @ ${HEAD_SHA:0:7} is live on port 5000."
