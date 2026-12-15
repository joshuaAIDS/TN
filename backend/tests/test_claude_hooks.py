"""The Claude Code hooks in .claude/hooks: commit / PR message check, secret scan before push, Python launcher.

Secret-looking test values are built from pieces at run time, so this file itself never trips the push scan.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

HOOKS = Path(__file__).resolve().parents[2] / ".claude" / "hooks"


def _load(name):
    spec = importlib.util.spec_from_file_location(f"hook_{name}", HOOKS / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


nc = _load("no_coauthor")
ss = _load("secret_scan_push")

AWS_KEY = "AKIA" + "ABCDEFGHIJKLMNOP"
PRIVATE_KEY = "-----BEGIN " + "RSA PRIVATE KEY-----"
ASSIGNED = "pass" + "word = 'Sup3rS3cretValue99'"


# ---------------------------------------------------------------- no_coauthor.py: what counts as a problem

@pytest.mark.parametrize("text", [
    "Fix\n\nCo-Authored-By: Someone <a@b.c>",
    "fix\nco-authored-by:x",
    "Written with Claude",
    "Thanks anthropic",
    "Generated with a tool",
    "🤖 done",
])
def test_problem_found(text):
    assert nc.problem(text)


@pytest.mark.parametrize("text", [
    "Add download buttons",
    "Hooks: update .claude/settings.json and .claude/hooks/run.sh",
    "Document CLAUDE.md",
    "Use $CLAUDE_PROJECT_DIR in hooks",
    "claudette is not a mention",
])
def test_paths_and_plain_messages_are_fine(text):
    assert nc.problem(text) is None


# ---------------------------------------------------------------- no_coauthor.py: commands

@pytest.mark.parametrize("command", [
    'git commit -m "Fix" -m "Co-Authored-By: X <x@y>"',
    'git commit -m "Made with Claude"',
    'git commit --message="Claude did it"',
    'git commit -mClaude',
    'git -C repo commit -am "Anthropic"',
    "git commit -m \"$(cat <<'EOF'\nFix bug\n\nGenerated with Claude Code\nEOF\n)\"",
    'gh pr create --title "Claude PR" --body "x"',
    'gh pr create -t "ok" -b "by claude"',
    'gh pr edit 12 --body "Anthropic"',
    'gh pr create --title="Claude"',
])
def test_refused_commands(command):
    assert nc.check(command, "")


@pytest.mark.parametrize("command", [
    'git commit -m "Add download buttons"',
    'git add .claude/hooks && git commit -m "Hooks: update .claude/settings.json"',
    'gh pr create --title "Downloads" --body "Per-record download"',
    "grep -r claude src",
    "cat CLAUDE.md",
    'git log --grep="claude"',
    'gh pr view 12',
])
def test_allowed_commands(command):
    assert nc.check(command, "") is None


def test_message_and_body_files_are_read(tmp_path):
    msg = tmp_path / "msg.txt"
    msg.write_text("Fix\n\nCo-Authored-By: X <x@y>\n", encoding="utf-8")
    assert nc.check(f"git commit -F {msg}", "")
    assert nc.check(f"git commit --file={msg}", "")
    body = tmp_path / "body.md"
    body.write_text("Summary\n\nGenerated with Claude Code", encoding="utf-8")
    assert nc.check(f"gh pr create --title T --body-file {body}", "")
    assert nc.check("gh pr create --title T --body-file body.md", str(tmp_path))       # relative to cwd
    clean = tmp_path / "clean.txt"
    clean.write_text("Add downloads", encoding="utf-8")
    assert nc.check(f"git commit -F {clean}", "") is None


def test_missing_message_file_does_not_crash():
    assert nc.check("git commit -F /no/such/file.txt", "") is None


def test_unparsable_command_is_checked_as_a_whole():
    assert nc.check('git commit -m "unclosed Claude', "")
    assert nc.check('git commit -m "unclosed fine', "") is None


def _run_hook(script, payload, cwd=None):
    return subprocess.run([sys.executable, str(HOOKS / script)], input=json.dumps(payload), capture_output=True,
                          text=True, encoding="utf-8", cwd=cwd, timeout=60)


def test_hook_denies_through_its_json_answer():
    r = _run_hook("no_coauthor.py", {"tool_input": {"command": 'git commit -m "x" -m "Co-Authored-By: a"'}, "cwd": ""})
    out = json.loads(r.stdout)["hookSpecificOutput"]
    assert r.returncode == 0 and out["permissionDecision"] == "deny" and "Co-Authored-By" in out["permissionDecisionReason"]


def test_hook_says_nothing_for_an_allowed_command():
    r = _run_hook("no_coauthor.py", {"tool_input": {"command": "ls -la"}})
    assert r.returncode == 0 and r.stdout == ""


def test_hook_text_mode():
    ok = subprocess.run([sys.executable, str(HOOKS / "no_coauthor.py"), "--text", "Add downloads"], capture_output=True, text=True)
    bad = subprocess.run([sys.executable, str(HOOKS / "no_coauthor.py"), "--text", "by Claude"], capture_output=True, text=True)
    assert (ok.returncode, ok.stdout.strip()) == (0, "OK")
    assert bad.returncode == 1 and "Claude" in bad.stdout


# ---------------------------------------------------------------- secret_scan_push.py

@pytest.fixture
def repo(tmp_path, monkeypatch):
    if not shutil.which("git"):
        pytest.skip("git is not installed")
    monkeypatch.chdir(tmp_path)

    def git(*args):
        subprocess.run(["git", *args], check=True, capture_output=True, text=True)

    git("init", "-q")
    git("config", "user.email", "test@example.com")
    git("config", "user.name", "Test")
    git("config", "commit.gpgsign", "false")

    def commit(files, msg="c"):
        for name, text in files.items():
            p = tmp_path / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
            git("add", name)
        git("commit", "-q", "-m", msg)

    return commit


def test_clean_commits_pass(repo):
    repo({"app.py": "print('hello')\n", ".env.example": "GIS_PASSWORD=\n"})
    assert ss.findings(ss.outgoing()) == []


@pytest.mark.parametrize("line, kind", [
    (f"KEY = '{AWS_KEY}'", "AWS access key"),
    (PRIVATE_KEY, "private key"),
    (ASSIGNED, "assigned secret"),
    ("token = 'sk-ant-" + "a" * 30 + "'", "Anthropic API key"),
    ("g = 'ghp_" + "A" * 36 + "'", "GitHub token"),
])
def test_secrets_in_added_lines_are_found(repo, line, kind):
    repo({"config.py": f"x = 1\n{line}\n"})
    found = ss.findings(ss.outgoing())
    assert len(found) == 1 and found[0].endswith(f"config.py:2: {kind}")


@pytest.mark.parametrize("name", [".env", "deploy/.env.production", "credentials.json", "id_rsa", "certs/server.pem"])
def test_secret_files_are_found(repo, name):
    repo({name: "anything\n"})
    assert any(f.endswith(f"{name}: file of a kind that holds secrets") for f in ss.findings(ss.outgoing()))


def test_placeholders_and_allowed_lines_pass(repo):
    repo({"settings.py": "password = os.environ['DB_PASSWORD']\n"
                         "api_key = 'your-api-key-here-please'\n"
                         f"KEY = '{AWS_KEY}'  # secret-scan: allow\n"})
    assert ss.findings(ss.outgoing()) == []


def test_only_commits_not_on_a_remote_are_scanned(repo, tmp_path):
    repo({"a.py": f"k = '{AWS_KEY}'\n"})
    subprocess.run(["git", "update-ref", "refs/remotes/origin/main", "HEAD"], check=True)    # pretend it is pushed
    repo({"b.py": "print(1)\n"})
    assert ss.findings(ss.outgoing()) == []


def test_report_lists_at_most_20():
    text = ss.report([f"abc1234 f.py:{i}: AWS access key" for i in range(25)])
    assert text.startswith("Push blocked") and "f.py:19" in text and "f.py:20" not in text and "and 5 more" in text


def test_push_hook_blocks_and_ignores_other_commands(repo, tmp_path):
    repo({"a.py": f"k = '{AWS_KEY}'\n"})
    blocked = _run_hook("secret_scan_push.py", {"tool_input": {"command": "git push origin main"}}, cwd=tmp_path)
    assert json.loads(blocked.stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"
    other = _run_hook("secret_scan_push.py", {"tool_input": {"command": "git status"}}, cwd=tmp_path)
    assert other.stdout == ""
    check = subprocess.run([sys.executable, str(HOOKS / "secret_scan_push.py"), "--check"], cwd=tmp_path,
                           capture_output=True, text=True)
    assert check.returncode == 1 and "AWS access key" in check.stdout


# ---------------------------------------------------------------- run.sh and settings.json

def _sh():
    for c in (shutil.which("sh"), r"C:\Program Files\Git\bin\sh.exe", "/bin/sh"):
        if c and os.path.exists(c):
            return c
    return None


def test_launcher_finds_a_python_and_runs_the_hook():
    sh = _sh()
    if not sh:
        pytest.skip("no sh on this machine")
    r = subprocess.run([sh, (HOOKS / "run.sh").as_posix(), (HOOKS / "no_coauthor.py").as_posix(), "--text", "Add downloads"],
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == "OK", r.stderr


def test_settings_wire_both_hooks_through_the_launcher():
    cfg = json.loads((HOOKS.parent / "settings.json").read_text(encoding="utf-8"))
    assert cfg["attribution"] == {"commit": "", "pr": "", "sessionUrl": False}
    (block,) = cfg["hooks"]["PreToolUse"]
    assert block["matcher"] == "Bash|PowerShell"
    cmds = [h["command"] for h in block["hooks"]]
    assert all("run.sh" in c for c in cmds)
    assert any("no_coauthor.py" in c for c in cmds) and any("secret_scan_push.py" in c for c in cmds)
    scan = next(h for h in block["hooks"] if "secret_scan_push.py" in h["command"])
    assert scan["onFailure"] == "block"


def test_launcher_keeps_lf_line_endings():
    assert b"\r\n" not in (HOOKS / "run.sh").read_bytes()
    assert "*.sh text eol=lf" in (HOOKS.parents[1] / ".gitattributes").read_text(encoding="utf-8")


@pytest.mark.parametrize("command", [
    'git commit -am "Claude"',
    'git commit -sam "Anthropic"',
    'git commit -amClaude',
    'git commit -a -m "fine" -m "Co-Authored-By: x"',
])
def test_short_option_clusters_are_read(command):
    assert nc.check(command, "")


def test_short_option_cluster_without_a_message_flag_is_ignored():
    assert nc.check('git commit -av -m "Add downloads"', "") is None


def test_windows_message_file_path(tmp_path):
    msg = tmp_path / "m.txt"
    msg.write_text("by Claude", encoding="utf-8")
    win = "C:\\" + str(msg.as_posix()).split(":/", 1)[-1].replace("/", "\\") if ":" in str(msg) else None
    if win is None:
        pytest.skip("not a Windows path")
    assert nc.check(f"git commit -F {win}", "")
