# AirTouch Control

## Change workflow

Every change, whichever agent or model makes it, follows this flow:

1. **Never commit to `main`.** Before editing, create a branch from `main`
   named after the change in the existing style (e.g. `AC-Off-Timer`,
   `AC-Power-UI`). Follow-up changes for the same request go on the same branch.
2. Make the change and **commit it on that branch** before ending your turn.
3. **Do not deploy, merge, push or delete branches yourself.** T3 Code project
   scripts do that:
   - **Deploy** (`scripts/deploy.sh`) runs automatically when your turn ends. It
     rebuilds the Docker image and relaunches the live container on port 5000
     from the current branch.
   - **Ship** (`scripts/ship.sh`) is run by the user clicking the Ship button
     once they approve. It merges the branch into `main` with `--no-ff`, pushes,
     redeploys from `main`, and deletes the branch locally and on GitHub.
4. **Approval phrases.** When the user says "ship it", "approved", "merge it",
   "LGTM" or anything else that approves the current change, run
   `./scripts/ship.sh` on the change branch (the same command as the Ship
   button) and report its output. Do not merge, push or delete branches by hand.
   If they ask you to deploy, run `./scripts/deploy.sh --force`.

## Project layout

- `airtouch_flask.py`: Flask API and static frontend server (port 5000)
- `airtouch_cmds.py`, `airtouch_monitor.py`: AirTouch protocol commands and monitoring
- `airtouch_frontend/`: Vite/Turbo frontend, built into the Docker image
- `build_docker.sh`: builds `airtouch_control:main`; `docker-compose.yml` runs it
- `run_dev.sh`: local dev servers (Flask on 5001 + Vite)
