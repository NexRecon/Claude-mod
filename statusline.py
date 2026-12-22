#!/usr/bin/env python3
"""Claude Code status line: a framed console with neon cut bars. No emojis."""
import json, os, re, subprocess, sys, time
from functools import reduce

CYAN, MAGENTA, VIOLET = (0, 240, 255), (255, 43, 214), (157, 123, 255)
GREEN, YELLOW, RED = (57, 255, 136), (255, 210, 63), (255, 56, 96)
TEXT, DIM, FRAME, TRACK = (223, 227, 238), (127, 135, 157), (71, 78, 99), (42, 48, 66)

def paint(color, text, bold=False):
    return f"\033[{'1;' if bold else ''}38;2;{color[0]};{color[1]};{color[2]}m{text}\033[0m"

def width(text):
    return len(re.sub(r"\033\[[0-9;]*m", "", text))

def level(p):
    return RED if p >= 90 else YELLOW if p >= 75 else None

def bar(p, n):
    on = min(n, max(1, round(n * p / 100))) if p > 0 else 0
    fade = lambda i: tuple(round(a + (b - a) * i / max(on - 1, 3)) for a, b in zip(CYAN, MAGENTA))
    return "".join(paint(level(p) or fade(i), "▌") for i in range(on)) + paint(TRACK, "▌" * (n - on))

def gauge(label, p, n, detail):
    text = f"{paint(DIM, label)} {bar(p, n)} {paint(level(p) or TEXT, f'{round(p)}%', True)}"
    return text + (f"  {paint(DIM, detail)}" if detail else "")

def until(at):
    s = max(int(at - time.time()), 0)
    d, h, m = s // 86400, s % 86400 // 3600, s % 3600 // 60
    return f"{d}d" if d else f"{h}h {m:02d}m" if h else f"{m}m"

def tokens(n):
    return f"{n / 1e6:g}M" if n >= 1e6 else f"{round(n / 1000)}K"

def render(d, columns, branch=""):
    get = lambda *keys: reduce(lambda o, k: o.get(k) if isinstance(o, dict) else None, keys, d)
    w = max(columns - 4, 20)  # Claude Code pads the line by two on each side
    if columns >= 110:
        # shortcut: fixed room for pets beside the prompt, whose width this script is not told. Raise 30 if the frame gets cut.
        w = min(w - 30, 150)
    line = lambda n: paint(FRAME, "─" * n)

    # The percentage counts against the auto-compact limit, not context_window_size, so only the tokens are shown.
    used, held = get("context_window", "used_percentage") or 0, get("context_window", "total_input_tokens") or 0
    data = [("CTX", used, tokens(held) if held else "")]
    for key, label in (("five_hour", "5H"), ("seven_day", "WK")):
        limit = get("rate_limits", key) or {}
        if limit.get("used_percentage") is not None:
            data.append((label, limit["used_percentage"], until(limit["resets_at"]) if limit.get("resets_at") else ""))

    # The longest bars and most detail that fit inside the frame.
    room = w - 4 - 3 * (len(data) - 1)
    for n, detail in [(n, True) for n in range(30, 5, -2)] + [(n, False) for n in range(10, 1, -2)]:
        gauges = [gauge(label, p, n, more if detail else "") for label, p, more in data]
        if sum(map(width, gauges)) <= room:
            break
    slots = len(gauges) - 1
    gap = max((room - sum(map(width, gauges))) // (2 * slots), 0) if slots else 0
    middle = (" " * (gap + 1) + paint(FRAME, "│") + " " * (gap + 1)).join(gauges)

    model = paint(CYAN, (get("model", "display_name") or "?").upper(), True)
    if get("effort", "level"):
        model += " " + paint(DIM, get("effort", "level"))
    place = paint(TEXT, os.path.basename(get("workspace", "current_dir") or os.getcwd()) or "/")
    if branch:
        place += " " + paint(VIOLET, branch)
    t = (get("cost", "total_duration_ms") or 0) // 1000
    foot = [paint(TEXT, f"${get('cost', 'total_cost_usd') or 0:.2f}"),
            paint(GREEN, f"+{get('cost', 'total_lines_added') or 0}") + " " + paint(RED, f"-{get('cost', 'total_lines_removed') or 0}"),
            paint(DIM, f"{t // 3600:02d}:{t % 3600 // 60:02d}")]

    def edge(left, right, parts, at_end):
        text = "".join(f" {p} " + (line(2) if i < len(parts) - 1 else "") for i, p in enumerate(parts))
        while parts and width(text) > w - 4:
            return edge(left, right, parts[:-1], at_end)
        fill = w - 3 - width(text)
        inner = line(fill) + text + line(1) if at_end else line(1) + text + line(fill)
        return paint(FRAME, left) + inner + paint(FRAME, right)

    body = paint(FRAME, "│") + " " + middle + " " * (w - 4 - width(middle)) + " " + paint(FRAME, "│")
    return "\n".join([edge("╭", "╮", [model, place], False), body, edge("╰", "╯", foot, True)])

def git_branch(cwd):
    try:
        return subprocess.run(["git", "-C", cwd, "branch", "--show-current"], capture_output=True, text=True, timeout=2).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""

if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        sample = {"model": {"display_name": "Opus 5.6"}, "effort": {"level": "high"}, "workspace": {"current_dir": "/x/opencode-playbook"},
                  "context_window": {"used_percentage": 46, "total_input_tokens": 184000}, "cost": {"total_cost_usd": 3.42, "total_duration_ms": 1900000},
                  "rate_limits": {"five_hour": {"used_percentage": 91.4, "resets_at": time.time() + 7800}, "seven_day": {"used_percentage": 78, "resets_at": time.time() + 2e5}}}
        for columns in (60, 80, 100, 124, 234):
            for d in (sample, {}):
                out = render(d, columns, "main").split("\n")
                widths = {width(l) for l in out}
                assert len(widths) == 1 and max(widths) <= columns - 4, (columns, widths)
                print("\n".join(out))
    else:
        data = json.load(sys.stdin)
        cwd = (data.get("workspace") or {}).get("current_dir") or os.getcwd()
        print(render(data, int(os.environ.get("COLUMNS") or 100), git_branch(cwd)))
