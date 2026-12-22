# Claude-mod: Ember and a neon status bar for Claude Code

![Claude Code with Ember, the tokens and cache line, and the neon status bar](images/screenshot.png)

*A real session, just after a click on Ember. The limits and changed lines are sample numbers.*

## Meet Ember

![Ember's moods: idle, working, needs you, finished, failed, asleep, clicked and muted](images/ember-moods.gif)

Ember is the buddy that makes the sounds:

- **Claude finishes, or you click Ember:** a tiny roar ([listen](ember/sounds/done.wav))
- **The cache is about to go cold:** a small voice says "Warning!" ([listen](ember/sounds/warning.wav))
- **You click the mouth:** Ember gets tape over it and stays quiet until you click again

## Install

Made and tested on Linux with Claude Code 2.1.356. It needs `python3`, and `pw-play` (PipeWire) for sound.

**Everything (Ember, sounds and the status bar).** Clone it somewhere it can stay, because Claude Code reads Ember from that folder:

```
git clone https://github.com/NexRecon/Claude-mod
cd Claude-mod
bash install.sh
```

Then start a new Claude Code session, or type `/reload-plugins` in an open one.

It replaces your current status line. The script first saves copies of your `settings.json` and `statusline.py` and prints where they are.

**Only Ember, the tokens line and the sounds,** without the status bar. Type this in Claude Code, answer `y`, then pick a scope:

```
/plugin install ember --marketplace NexRecon/Claude-mod
```

Or open Claude Code in this folder and say: *Read README.md, check install.sh, and install this for me.*

## What you get

- **Status bar:** model, folder, branch, context, 5 hour and weekly limits, cost, lines changed, time. Bars turn yellow at 75% and red at 90%. The limits only show on a Claude subscription.
- **Tokens and cache line:** minutes until the prompt cache goes cold, how much was reused, and what fills the chat.
- **Ember:** works, celebrates, gets dizzy when something fails, sleeps, and shows a `!` when Claude needs you. Click for hearts and a sound.
- **Sounds:** one when Claude finishes, and a spoken warning 10 minutes before the cache goes cold.

| Do this | To |
|---|---|
| Click Ember's mouth, or `/ember mute` | Turn all sounds off or on |
| `/ember hide` | Hide or show Ember |

Ember needs the fullscreen view (`/tui fullscreen`) and a window at least 110 columns wide.

## Change it

- **Volume:** `VOLUME` at the top of `ember/hooks/register.tsx`, then `/reload-plugins`.
- **Colors:** the top of `statusline.py` (the installed copy is in `~/.claude`), and `C` in `ember/hooks/register.tsx`.
- **Sounds:** replace `ember/sounds/done.wav` or `warning.wav`, keeping the names.
- **On a Mac (not tested):** in `ember/hooks/register.tsx`, change `'pw-play', '--volume', VOLUME` to `'afplay', '-v', VOLUME`.

## Remove it

```
claude plugin uninstall ember@my-mods
claude plugin marketplace remove my-mods
```

Then copy your `settings.json` and `statusline.py` backups back in `~/.claude`. If you had no status line before, delete the `statusLine` part of `settings.json`.
