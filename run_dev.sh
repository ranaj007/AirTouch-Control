#!/bin/bash

cd /home/engineer/GitHub/AirTouch-Control || exit 1

# Set development mode for AirTouch Control
export FLASK_PORT=5001

# Start Python in the background, hiding its output
/home/engineer/GitHub/AirTouch-Control/.venv/bin/python airtouch_flask.py >/dev/null 2>&1 &
PYTHON_PID=$!

# Make sure Ctrl+C also stops the Python process
trap 'kill "$PYTHON_PID" 2>/dev/null; exit 0' INT TERM

# Start the frontend
cd /home/engineer/GitHub/AirTouch-Control/airtouch_frontend || exit 1
npm run dev -- --host 0.0.0.0