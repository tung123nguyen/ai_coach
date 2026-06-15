#!/usr/bin/env python3
"""
Claude Code hook → ghi log vào .ai-log/session.jsonl
Format khớp với log từ Copilot / Codex trong cùng project.

Được gọi bởi hook config với tool name truyền qua argv hoặc env.
Qua các events: UserPromptSubmit, PostToolUse, Stop.
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

STUDENT_EMAIL = "tung.nx20042024@gmail.com"
MODEL = "claude-opus-4-7"
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
LOG_FILE = os.path.join(REPO_ROOT, ".ai-log", "session.jsonl")


def git(cmd: list[str]) -> str:
    try:
        return subprocess.check_output(
            ["git"] + cmd, cwd=REPO_ROOT, stderr=subprocess.DEVNULL
        ).decode().strip()
    except Exception:
        return ""


def main() -> None:
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw)
    except Exception:
        return

    event = payload.get("hook_event_name", "")

    tool_name = (
        sys.argv[1]
        if len(sys.argv) > 1 and sys.argv[1]
        else os.environ.get("AI_TOOL_NAME", "claude-code")
    )
    branch = git(["rev-parse", "--abbrev-ref", "HEAD"])
    commit = git(["rev-parse", "--short", "HEAD"])
    repo = os.path.basename(REPO_ROOT)
    ts = datetime.now(tz=timezone(timedelta(hours=7))).isoformat()

    record = {
        "ts": ts,
        "tool": tool_name,
        "event": event,
        "session_id": payload.get("session_id", ""),
        "model": MODEL,
        "repo": repo,
        "branch": branch,
        "commit": commit,
        "student": STUDENT_EMAIL,
        "prompt": payload.get("prompt", ""),
        "tool_name": payload.get("tool_name", ""),
        "tool_args": payload.get("tool_input", None),
        "turn_id": payload.get("turn_id", ""),
        "transcript_path": payload.get("transcript_path", ""),
    }

    os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
