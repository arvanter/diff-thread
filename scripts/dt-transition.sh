#!/usr/bin/env bash
# dt-transition — Move a ticket/plan/epic to a new status
#
# Usage: ./scripts/dt-transition.sh <ID> <status>
#   ID:     e.g. DT-028 or EP-003
#   status: pending | in-progress | done | cancelled

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AI="$REPO_ROOT/.ai"

usage() {
  echo "Usage: $0 <ID> <status>"
  echo "  status: pending | in-progress | done | cancelled"
  exit 1
}

[[ $# -ne 2 ]] && usage

ID="${1^^}"
TARGET="$2"

case "$TARGET" in
  pending|in-progress|done|cancelled) ;;
  *) echo "Error: invalid status '$TARGET'. Must be: pending | in-progress | done | cancelled"; exit 1 ;;
esac

label_for() {
  case "$1" in
    pending)     echo "Pending" ;;
    in-progress) echo "In Progress" ;;
    done)        echo "Done" ;;
    cancelled)   echo "Cancelled" ;;
  esac
}

# Folder name for each artefact type given a target status.
# Tickets use done/cancelled; epics and plans use completed (no separate
# cancelled folder — a cancelled epic/plan is still "completed", just not
# successfully) — this matches the actual .ai/ directory layout, not just
# the per-command docs, to avoid the done/completed drift seen elsewhere.
ticket_folder() {
  case "$1" in
    pending)     echo "pending" ;;
    in-progress) echo "in-progress" ;;
    done)        echo "done" ;;
    cancelled)   echo "cancelled" ;;
  esac
}

plan_folder() {
  case "$1" in
    pending)        echo "pending" ;;
    in-progress)    echo "in-progress" ;;
    done|cancelled) echo "completed" ;;
  esac
}

epic_folder() {
  case "$1" in
    pending)        echo "pending" ;;
    in-progress)    echo "in-progress" ;;
    done|cancelled) echo "completed" ;;
  esac
}

transition() {
  local base="$1"
  local folder_fn="$2"
  local type_label="$3"

  local src
  # -iname: IDs are upper-cased above, but split-plan suffixes are lower
  # case on disk (e.g. DT-001a-*.md).
  src=$(find "$base" -iname "${ID}-*.md" ! -name "_template.md" 2>/dev/null | head -1)
  [[ -z "$src" ]] && return 0

  local target_folder
  target_folder=$($folder_fn "$TARGET")
  local dest="$base/$target_folder/$(basename "$src")"

  if [[ "$src" == "$dest" ]]; then
    printf "  %-7s already in %s/\n" "$type_label:" "$target_folder"
    return 0
  fi

  # git doesn't track empty folders, so the target may not exist in a clone.
  mkdir -p "$(dirname "$dest")"
  mv "$src" "$dest"

  local label today
  label=$(label_for "$TARGET")
  today=$(date +%Y-%m-%d)

  # Update Status and Updated date in the file header
  sed -i \
    -e 's/\*\*Status:\*\* `[^`]*`/\*\*Status:\*\* `'"$label"'`/' \
    -e 's/\*\*Updated:\*\* [0-9][0-9-]*/\*\*Updated:\*\* '"$today"'/' \
    "$dest"

  printf "  %-7s %s/ — Status: %s, Updated: %s\n" "$type_label:" "$target_folder" "$label" "$today"
}

echo "Transitioning $ID → $TARGET"
transition "$AI/tickets" ticket_folder "Ticket"
transition "$AI/plans"   plan_folder   "Plan"
transition "$AI/epics"   epic_folder   "Epic"
echo "Done."
