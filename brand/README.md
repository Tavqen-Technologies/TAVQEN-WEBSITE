# Tavqen Technology — brand

`reference/tavqen-tq-logo-reference.png` is the supplied logo. The production mark is a vector rebuild of it
(`website/src/lib/brand.ts`): same intertwined T and Q, same proportions, cleaned geometry — one true circle for
the Q ring, 45° cuts, and a uniform gap where the tail passes over the ring.

| Colour | Hex | Use |
| --- | --- | --- |
The website uses a **pure light theme**: white canvas, blue and cyan as controlled accents.

| Colour | Hex | Use |
| --- | --- | --- |
| Ocean Blue | `#1261A0` | primary buttons, links, active navigation, labels, icons |
| Electric Cyan | `#00CFE8` | small highlights, indicators, decorative lines, focus ring (never text) |
| Ice Blue | `#EAF4F8` | highlighted surfaces, secondary buttons |
| White / `#F4F8FA` | | page background / alternate sections, footer |
| Charcoal | `#17212B` | primary text |

Primary logo variant: `color-light` — cyan T and arc, silver ring and tail (as in the reference), with the silvers a
touch deeper (`#93A8BB` / `#B3C3D1`) so they hold on white.

Logo files (`website/public/brand/`): `tavqen-mark-on-light.svg` (primary), `tavqen-mark.svg` (original palette, for
dark artwork), mono white (`mono-ice`) / mono ocean (`mono-navy`, file name kept for compatibility),
`tavqen-app-icon.svg` (light tile, like the reference), horizontal lockups, PNG icons (192/512), light social card `tavqen-og.png`.
Regenerate after any change to the mark: `cd website && node scripts/generate-brand-assets.mjs`.
Note: the standalone lockup SVGs reference Manrope by name; where it isn't installed they fall back to a system font.
