# Selawik (bundled web font)

- Source: https://github.com/microsoft/Selawik — release 1.01 (`Selawik_Release.zip`,
  SHA-256 `3f62c51e05e3b5a1e6241cf92a371f0be2ea1183aa87b30718bbd40832a8d423`).
- Copyright 2015 Microsoft Corporation, with Reserved Font Name "Selawik".
- Licence: SIL Open Font License 1.1 — full text in `OFL.txt` (must stay with these files).
- Files are the unmodified release WOFF2 files: `selawkl` (300 Light), `selawksl` (350 Semilight),
  `selawk` (400 Regular), `selawksb` (600 Semibold), `selawkb` (700 Bold).

Why: the approved design was rendered with the operating system's Segoe UI. Selawik is Microsoft's
open-source, Segoe-UI-metric-compatible fallback, so non-Windows visitors get the same text widths,
line breaks and rhythm. Font stack used by the public site (see `src/index.css`):
`"Segoe UI", Selawik, -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif`.
