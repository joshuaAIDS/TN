"""PreToolUse hook: before a git push, scan the commits not yet on any remote and refuse the push if one
adds a secret or a secret-bearing file.

Only added lines are checked. A line that must stay can be marked with "secret-scan: allow".
Usage outside Claude Code: python .claude/hooks/secret_scan_push.py --check
"""
import json
import re
import subprocess
import sys

PUSH = re.compile(r"\bgit\b[^|;&]*\bpush\b")
ALLOW = "secret-scan: allow"

PATTERNS = [
    ("private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("AWS access key", re.compile(r"\b(AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("Anthropic API key", re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}")),
    ("OpenAI API key", re.compile(r"\bsk-(proj-)?[A-Za-z0-9]{32,}")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("Groq API key", re.compile(r"\bgsk_[A-Za-z0-9]{40,}")),
    ("GitHub token", re.compile(r"\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{50,}")),
    ("Slack token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}")),
    ("assigned secret", re.compile(
        r"(?i)\b[\w-]*(password|passwd|secret|api_?key|access_?token|auth_?token)\b\s*[:=]\s*['\"]?"
        r"(?!\s*(?:os\.|process\.|getenv|environ|\$\{?|<|your|xxx|changeme|example|placeholder|none|null|true|false)"
        r"\b)[A-Za-z0-9/+_.@!#%^&*-]{12,}")),
]
SECRET_FILE = re.compile(r"(^|/)(\.env(\.[\w-]+)?|credentials\.json|id_(rsa|dsa|ecdsa|ed25519)|[^/]+\.(pem|p12|pfx|key))$")
SAFE_FILE = re.compile(r"(^|/)\.env\.(example|sample|template)$")


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def outgoing() -> list[str]:
    return git("rev-list", "HEAD", "--not", "--remotes").split()


def findings(commits: list[str]) -> list[str]:
    out = []
    for c in commits:
        # --root: a repository's first commit has no parent and would otherwise list no files
        for path in git("diff-tree", "--root", "--no-commit-id", "--name-only", "--diff-filter=AM", "-r", c).splitlines():
            if SECRET_FILE.search(path) and not SAFE_FILE.search(path):
                out.append(f"{c[:7]} {path}: file of a kind that holds secrets")
        path, line_no = "", 0
        for line in git("show", "--no-color", "--format=", "--unified=0", c).splitlines():
            if line.startswith("+++ "):
                path = line[6:] if line.startswith("+++ b/") else line[4:]
            elif line.startswith("@@"):
                m = re.search(r"\+(\d+)", line)
                line_no = int(m.group(1)) if m else 0
            elif line.startswith("+"):
                if ALLOW not in line:
                    for name, rx in PATTERNS:
                        if rx.search(line):
                            out.append(f"{c[:7]} {path}:{line_no}: {name}")
                            break
                line_no += 1
    return out


def report(found: list[str]) -> str:
    shown = "\n".join(found[:20]) + (f"\n... and {len(found) - 20} more" if len(found) > 20 else "")
    return ("Push blocked: the commits being pushed add possible secrets.\n" + shown +
            f"\nRemove them from the commits (amend or rebase), or mark a false positive with '{ALLOW}'.")


def main():
    if "--check" in sys.argv:
        found = findings(outgoing())
        print(report(found) if found else "No secrets found in the commits not yet pushed.")
        sys.exit(1 if found else 0)
    payload = json.load(sys.stdin)
    command = (payload.get("tool_input") or {}).get("command") or ""
    if not PUSH.search(command):
        return
    found = findings(outgoing())
    if found:
        json.dump({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": report(found),
        }}, sys.stdout)


if __name__ == "__main__":
    main()
