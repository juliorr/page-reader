#!/usr/bin/env bash
# Builds the image if needed and reads the given URLs in a containerized browser.
# The fixed container name prevents two runs from sharing the browser profile.
# SYS_CHROOT is kept because the seccomp profile only allows the Chromium sandbox to chroot with it.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output
if ! build_log=$(docker build -t page-reader . 2>&1); then
  echo "$build_log" >&2
  exit 1
fi
exec docker run --rm --name page-reader --init --ipc=host \
  --cap-drop=ALL --cap-add=SYS_CHROOT --security-opt=no-new-privileges \
  --security-opt "seccomp=$PWD/seccomp_profile.json" \
  -e READER_LOCALE -e READER_TIMEZONE \
  -v page-reader-profile:/data/profile \
  -v "$PWD/output:/data/output" \
  page-reader "$@"
