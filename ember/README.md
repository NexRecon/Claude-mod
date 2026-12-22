# Ember

A small dragon beside the message box, a tokens and cache line above it, and two sounds.

- Click Ember for hearts and a sound. Click the mouth, or type `/ember mute`, to turn sounds off or on.
- `/ember hide` hides or shows the dragon. It also steps aside in windows under 110 columns.
- `done.wav` plays when Claude finishes. `warning.wav` plays once, 10 minutes before the prompt cache goes cold (1 minute on a 5 minute cache).

Sounds need `pw-play` (PipeWire, Linux). The volume is `VOLUME` in `hooks/register.tsx`. After an edit, run `/reload-plugins`.
