# OrcaEchoKeyConfig

Unofficial keymap editor and live view for the Keychron Orca echo, by KoiChem.
Not affiliated with or endorsed by Keychron.

## Status

Development / technical verification phase.

- `index.html` — read-only connection diagnostic page (WebHID).
  It enumerates HID collections and runs an allowlist of read-only commands
  to check whether the current layer, physical key matrix, and keymap can be
  read directly from the device (wired USB or Keychron Link receiver).
  It never writes settings to the device and never stores or sends key input history.

The full configurator (keymap editing + always-on live view) will be built
once direct device communication is verified on real hardware.

## Safety

- Read-only commands only; no arbitrary packet sender.
- One outstanding request at a time, with response matching.
- On timeout or unexpected responses, the session stops instead of retrying.
