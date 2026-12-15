"""PreToolUse hook: keep Claude out of commit messages and pull requests.

Refuses
  - a git commit whose message has a Co-Authored-By trailer or mentions Claude / Anthropic, and
  - a gh pr create / gh pr edit whose title or description mentions Claude / Anthropic.

Only the message itself is checked: -m / --message, heredocs inside them, and files passed with -F / --file
(commit) or --body-file / -F (gh). Paths such as .claude/hooks or CLAUDE.md are not counted as a mention.
Reads the hook payload on stdin.
Usage outside Claude Code: python .claude/hooks/no_coauthor.py --text "message to check"
"""
import json
import re
import shlex
import sys
from pathlib import Path

TRAILER = re.compile(r"co-authored-by\s*:", re.I)
MENTION = re.compile(r"\b(claude|anthropic)\b|generated with|🤖", re.I)
PATHS = re.compile(r"[\w./-]*\.claude/[\w./-]*|\bCLAUDE\.md\b|\$CLAUDE_PROJECT_DIR", re.I)  # file paths, not mentions

COMMIT = re.compile(r"\bgit\b[^|;&]*\b(commit|commit-tree)\b")
GH_PR = re.compile(r"\bgh\b[^|;&]*\bpr\b[^|;&]*\b(create|edit)\b")

# flag -> True if its value is a file holding the text
COMMIT_FLAGS = {"-m": False, "--message": False, "-F": True, "--file": True}
GH_FLAGS = {"-t": False, "--title": False, "-b": False, "--body": False, "-F": True, "--body-file": True}


def native_path(p: str) -> Path:
    """'/c/Users/x' (Git Bash on Windows) -> 'C:/Users/x'; other paths unchanged."""
    m = re.match(r"^/([a-zA-Z])/(.*)", p)
    return Path(f"{m.group(1).upper()}:/{m.group(2)}") if m and sys.platform == "win32" else Path(p)


def read_file(value: str, cwd: str) -> str:
    if value == "-":
        return ""
    f = native_path(value)
    path = f if f.is_absolute() else Path(cwd or ".") / f
    try:
        return path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""


WIN_PATH = re.compile(r"(?<![\w/])([A-Za-z]):\\([^\s\"']*)")


def _short_cluster(w: str, flags: dict):
    """'-am' / '-amText' / '-sF' (short options run together) -> (flag, value in the same word or None)."""
    if not w.startswith("-") or w.startswith("--") or len(w) < 3:
        return None
    for i, ch in enumerate(w[1:], 1):
        if f"-{ch}" in flags:
            return f"-{ch}", (w[i + 1:] or None)
        if not ch.isalpha():
            return None
    return None


def message_texts(command: str, flags: dict, cwd: str) -> list[str]:
    """The texts given to the message flags (-m "a" -m "b", --message=a, -F file, -mText, -am "a")."""
    command = WIN_PATH.sub(lambda m: f"{m.group(1)}:/{m.group(2).replace(chr(92), '/')}", command)  # C:\x -> C:/x
    try:
        words = shlex.split(command, posix=True)
    except ValueError:
        return [command]  # unparsable: check the whole command
    out = []
    for i, w in enumerate(words):
        value, is_file = None, False
        nxt = words[i + 1] if i + 1 < len(words) else None
        if w in flags:
            value, is_file = nxt, flags[w]
        elif "=" in w and w.split("=", 1)[0] in flags and w.startswith("--"):
            name, value = w.split("=", 1)
            is_file = flags[name]
        elif cluster := _short_cluster(w, flags):
            flag, inline = cluster
            value, is_file = (inline if inline is not None else nxt), flags[flag]
        if value is not None:
            out.append(read_file(value, cwd) if is_file else value)
    return out


def problem(text: str) -> str | None:
    if TRAILER.search(text):
        return "a Co-Authored-By trailer"
    m = MENTION.search(PATHS.sub(" ", text))
    return f"a mention of Claude (“{m.group(0)}”)" if m else None


def check(command: str, cwd: str) -> str | None:
    """Reason to refuse the command, or None."""
    if COMMIT.search(command):
        what, flags = "commit message", COMMIT_FLAGS
    elif GH_PR.search(command):
        what, flags = "pull request title or description", GH_FLAGS
    else:
        return None
    for text in message_texts(command, flags, cwd):
        found = problem(text)
        if found:
            return (f"The {what} contains {found}. This repository keeps Claude out of commit messages, "
                    f"co-author trailers and pull request descriptions. Remove it and try again.")
    return None


def main():
    if "--text" in sys.argv:
        found = problem(sys.argv[sys.argv.index("--text") + 1] if len(sys.argv) > sys.argv.index("--text") + 1 else "")
        print(found or "OK")
        sys.exit(1 if found else 0)
    payload = json.load(sys.stdin)
    command = (payload.get("tool_input") or {}).get("command") or ""
    reason = check(command, payload.get("cwd", ""))
    if reason:
        json.dump({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": reason,
        }}, sys.stdout)


if __name__ == "__main__":
    main()
