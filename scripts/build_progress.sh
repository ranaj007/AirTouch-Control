#!/bin/bash
# Print a one-line progress summary of a deploy/ship run from its log file.
# The run must use plain BuildKit output and end with an EXIT line, e.g.:
#   nohup bash -c 'BUILDKIT_PROGRESS=plain ./scripts/ship.sh; echo "EXIT $?"' > "$LOG" 2>&1 &
#   ./scripts/build_progress.sh "$LOG"
# Example: "Deploy: building main @ 11cfca0... | [##########----------] 7/14 | builder 5/8 RUN npm install"
LOG="${1:?usage: build_progress.sh <log file>}"
[ -f "$LOG" ] || { echo "waiting for $LOG"; exit 0; }

awk '
  match($0, /^#[0-9]+ \[[^]]* [0-9]+\/[0-9]+\]/) {
    id = $1; hdr = $0; sub(/^#[0-9]+ \[/, "", hdr)
    split(hdr, a, "]"); stage = a[1]; name = a[2]; sub(/^ /, "", name)
    n = stage; sub(/.* /, "", n); split(n, ij, "/")
    sname = stage; sub(/ [0-9]+\/[0-9]+$/, "", sname)
    total[sname] = ij[2]
    if (!(id in step)) { step[id] = stage " " substr(name, 1, 50); order[++k] = id }
    next
  }
  /^#[0-9]+ (DONE|CACHED)/ { done[$1] = 1; next }
  /^#[0-9]+ exporting/      { exporting = $1; next }
  /^#[0-9]+ ERROR|^ERROR|^error|failed to solve/ { err = $0; next }
  /^(Ship|Deploy):/         { phase = $0; next }
  /^EXIT [0-9]+$/           { exitcode = $2; next }
  / Container .* (Recreate|Recreated|Starting|Started)$/ { container = "container " tolower($NF); next }
  END {
    for (s in total) t += total[s]
    for (i = 1; i <= k; i++) { if (order[i] in done) d++; else cur = step[order[i]] }
    if (phase == "") phase = "starting"
    line = phase
    if (t > 0) {
      w = 20; f = int(d * w / t); bar = ""
      for (i = 0; i < w; i++) bar = bar (i < f ? "#" : "-")
      line = line " | [" bar "] " d "/" t
      if (cur != "") line = line " | " cur
      else if (container != "") line = line " | " container
      else if (exporting != "" && !(exporting in done)) line = line " | exporting image"
    }
    if (exitcode != "") line = line " | finished, exit " exitcode
    if (err != "") line = line " | ERROR: " substr(err, 1, 120)
    print line
  }
' "$LOG"
