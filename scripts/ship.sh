#!/bin/bash
# Approve a change: merge the branch into main, push, redeploy from main and
# delete the branch locally and on GitHub. Run by the T3 Code "Ship" button.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

BRANCH="${1:-$(git branch --show-current)}"
if [ -z "$BRANCH" ] || [ "$BRANCH" = "main" ]; then
  echo "Ship: check out the change branch first (currently on '${BRANCH:-detached}')." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Ship: uncommitted changes on $BRANCH; commit or discard them first." >&2
  exit 1
fi

echo "Ship: merging $BRANCH into main..."
git checkout main
git pull --ff-only origin main
git merge --no-ff "$BRANCH" -m "Merge branch '$BRANCH'"
git push origin main

./scripts/deploy.sh --force

git branch -d "$BRANCH"
if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
  git push origin --delete "$BRANCH"
fi
echo "Ship: $BRANCH merged, pushed, deployed and deleted."
