# Content and Asset Mapping

Compares the design's verbatim content (Phase 1 `CONTENT_INVENTORY.md`) and media (`ASSET_INVENTORY.md`) with the original website's content (seed `apps/cms/management/commands/seed_site.py`, local database, `website/public/brand/`).

**Rule applied:** no invented company facts, testimonials, certifications, client relationships, project claims or statistics are to be published. Items marked **OWNER VERIFICATION** must be explicitly confirmed by the business owner before entry into the CMS; until then they are excluded.

Content classes: **REUSE** (existing CMS content fits) · **NEW** (design adds) · **UPDATE** (both exist, wording differs) · **MISSING** (design needs, no source) · **DUPLICATE** · **PLACEHOLDER** · **OWNER VERIFICATION**.

---

## 1. Phase 1 critical findings — status

| # | Finding | Design content | Original content | Decision | Status |
|---|---|---|---|---|---|
| CF-1 | Four questionable client project images | `gramsetu/finora/medicare/shopora.webp` show unrelated third-party sites, real brands (Stake, boAt) and identifiable people | No such projects/images; local projects "pdf"/"vpn" are test data | **Do not migrate any of the four images.** Projects themselves need owner proof (BD-08) | OWNER VERIFICATION — BLOCKED |
| CF-2 | Five unverified testimonials | Asad R., Elena Rostova, David Chen, Sarah Jenkins, Marcus Sterling; "Verified" chips; "38%" metric | No testimonials exist (original policy: "Nothing fabricated — no … testimonials") | Section hidden until genuine, consented testimonials are supplied; never emit Review schema for unverified items (BD-02) | OWNER VERIFICATION — BLOCKED |
| CF-3 | Unverified certification & monitoring claims | "SOC-2 Certified/Ready", "99.99% Uptime", "10x Output", "99 Performance", "★★★★★ 4.9", "24/7 uptime monitoring", "SLA maintenance agreements", "Mutual NDA protected", "senior engineering director", "respond within 24/48 hours", "99.95%+ crash-free", "100% source ownership" | None | Strip from visuals/copy unless each claim is confirmed (BD-16) | OWNER VERIFICATION |
| CF-4 | Product images showing unrelated applications | Phone cards use `mobile.avif` (fitness app), `website.avif` (agency site), `product1–4.webp` (= project placeholders) | Product records exist; PDF has 1 screenshot (generic screenshot file) | Use **real** `pdf-*` / `vplayer-*` screenshots from the design repo (genuine product screens) after owner confirms they are current; drop placeholder phone images and unverified phone taglines (OCR, e-Sign, Cloud Vault, 8K, PiP) | OWNER VERIFICATION |
| CF-5 | 2026 founding-year claim | "Founded in 2026", "Est. 2026", origin stamp "2026" | No founding year anywhere in CMS | Add `founded_year` only if confirmed (BD-05) | OWNER VERIFICATION |
| CF-6 | Open roles and salary claims | 5 roles (ENG-01 … AI-05) with ₹8L–₹22L bands, "We're Hiring", "Hiring" badge, perks ("Top-tier hardware", "Learning budget", "Zero layers of management") | 1 published opening "UI/UX Developer" (part-time); careers page sections | Enter only real, current openings; compensation only if owner approves publishing it (BD-04) | OWNER VERIFICATION |

## 2. Company identity

| Item | Design | Original | Class | Action |
|---|---|---|---|---|
| Company name | "TAVQEN Technologies", "TAVQEN Technology", "TAVQEN Technologies Private Limited" (inconsistent) | `site_name` "Tavqen Technology" (seed + DB) | UPDATE · OWNER VERIFICATION | BD-06: one display name + one legal name |
| Tagline / positioning | "Building digital products delivering powerful services." (grammar issue) | "Technology that moves ideas forward." / DB home hero "We Build Technology That Moves You Forward." | UPDATE | Owner selects; edit in CMS |
| Business identity | "digital technology studio/company" | "Software studio · Product company" | REUSE | Matches the requested identity (Software Studio + Product Company) |
| Location | "Indore, Madhya Pradesh, India" | `address` empty | MISSING · OWNER VERIFICATION | Enter only verified location text |
| Email | `tavqentechnologies@gmail.com` | `contact_email` set (value not reproduced) | OWNER VERIFICATION | Confirm which address is official |
| Phone / WhatsApp | `+91 91723 60707` | `phone` set (value not reproduced); no WhatsApp field | MISSING (WhatsApp) · OWNER VERIFICATION | Add field; confirm number |
| Office hours | "Mon – Fri · 9:30 AM – 7:00 PM IST" | none | MISSING · OWNER VERIFICATION | New setting |
| Social links | generic twitter.com / linkedin.com / github.com | one LinkedIn test URL (`…tavqen_testing`) | PLACEHOLDER (both) | BD-11 |
| Availability text | "Available for Q1 & Q2 Projects" (time-bound) | boolean "Accepting new projects" | UPDATE | BD-15 |

## 3. Services

| Design service (5) | Closest existing service (8) | Class | Notes |
|---|---|---|---|
| Mobile App Development | Mobile Application Development (`mobile-application-development`) | UPDATE | Platform scope inconsistent in design (Android vs iOS, React Native vs Flutter) — owner to fix |
| Website Development | Web Development (`web-development`) | UPDATE | |
| AI Solutions (& Integration/Automation) | — | NEW · OWNER VERIFICATION | No AI service today; needs `ai` icon + record |
| Custom Software (Development) | Custom Software Development (`custom-software-development`) | UPDATE | |
| Game Development | Game Development (`game-development`) | UPDATE | 2D vs 3D scope inconsistent in design |
| — | UI/UX Design, Backend & API Development, Cloud & Deployment Solutions, Digital Product Development | Not in design | BD-03: keep (published), merge or unpublish (not delete) |

Design service detail content (overview, challenge, solution, metrics like "99% Focus on Quality", "24/7 Automation", timelines "4–12 Weeks", engagement models, deliverables, process, stacks) — **NEW**; metrics and timelines are OWNER VERIFICATION items. Existing `deliverables` (title/description) per service are REUSE candidates.

## 4. Products

| Design | Original record | Class | Notes |
|---|---|---|---|
| TAVQEN PDF (Available, v1.0, Android, 22+ tools, 4 features) | Tavqen PDF (`tavqen-pdf`, published, available, v1.0, 1 screenshot, features empty) | UPDATE | Design detail copy is concrete and matches real screenshots (Phase 1 strength); owner to confirm "22+ tools" |
| TAVQEN VPlayer / "V Player" (Available, v1.0) | Tavqen VPlayer (`tavqen-vplayer`, published, **in_development**, no content) | UPDATE · OWNER VERIFICATION | Lifecycle conflict: design says Available |
| TAVQEN ImageTool (In Development; no detail page) | Tavqen ImageTool (`tavqen-imagetool`, published, in_development) | REUSE | Real slug fixes the design's ImageTool→PDF defect |
| — | Tavqen VPN (`tavqen-vpn`, published, in_development) | Not in design | BD-07 |
| Product categories: Documents & Productivity, Media & Entertainment, Creative Tools | Productivity, Media, Utilities, Security & Privacy | UPDATE | BD-07 |
| Products page principles (4), lifecycle (6), CTA note | none | NEW | Low-risk descriptive copy; owner approval |
| Nav label "SaaS Products" | "Products" | UPDATE | Products are mobile apps — BD-07 |

## 5. Projects

| Design | Original | Class | Notes |
|---|---|---|---|
| GramSetu, Finora, MediCare, Shopora (client projects with descriptions, impact, stats, stacks) | none matching; DB has test projects "pdf", "vpn" (kind client, featured) | OWNER VERIFICATION · PLACEHOLDER | BD-08; do not publish without evidence and client permission (`client_name` help text already requires permission) |
| Project categories Web & Mobile / FinTech / Healthcare / E-Commerce | Web, Mobile, Software, Games, Design | UPDATE | Depends on real projects |

## 6. Company page content

| Design | Original | Class |
|---|---|---|
| Story chapters (founded 2026, purpose) | `story` section (no year) | UPDATE · OWNER VERIFICATION (year) |
| Vision "Building a Global Technology Future." / Mission "Making Technology Work for Everyone." | Mission "To turn meaningful ideas into reliable, well-crafted technology." / Vision "To be a technology company people trust…" | UPDATE (owner chooses) |
| Values: Innovation, Collaboration, Transparency, Ownership, Learning, Excellence | Craft, Honesty, Ownership, Curiosity, Longevity | UPDATE (owner chooses) |
| Capability tiles (8) | Home `capabilities` (6) | UPDATE/NEW |
| Looking Ahead (4 goals) | `journey` (milestones) | NEW |
| Team | `team` section + 1 team member record | Not in design (BD-14) |

## 7. Home content

| Design | Original | Class |
|---|---|---|
| Hero H1/subtitle | Home hero fields | UPDATE |
| Why TAVQEN principles (6) | `philosophy`, `capabilities` partly overlap | NEW |
| How TAVQEN steps Discover/Design/Build/Evolve | `approach`: Discover/Design/Build/Launch & evolve | REUSE (near-identical) |
| FAQs (7: capabilities, process, technology, timeline, engagement, support, ownership) | FAQs (5: projects, products, careers) | UPDATE · OWNER VERIFICATION (stack list, timelines, SLA, IP terms in answers) |
| Testimonials | none | BLOCKED (CF-2) |

## 8. Duplicate / inconsistent content to resolve before seeding

| Item | Where | Resolution |
|---|---|---|
| "Have an idea? Let's turn it into reality/something real." repeated on 4 pages | Company, Services, Start a Project CTAs | One CTA text per page in CMS; owner decides |
| Principles in four forms (Why 6, Values 6, Founder reasons 4, Product principles 4) | Home, Company, Services, Products | Keep, but edit to avoid repetition |
| Project detail repeats title + description | Template | Template change (show once) |
| Three process models (4-step, per-service 4-phase, 6-step lifecycle) | Home, service detail, Products | Acceptable; owner confirms |
| Tech stack contradictions (FAQ vs service details vs careers) | FAQ, services, careers | Owner editorial pass |

## 9. Asset mapping

| Asset (design path) | Content | Original equivalent | Reuse? | Notes |
|---|---|---|---|---|
| `src/assits/Tavqen-logo.png` (364×83) | Horizontal TQ logo | `website/public/brand/*` generated from `src/lib/brand.ts` (traced from `brand/reference/`), `favicon.svg`, `apple-touch-icon.png` | **Use original brand system** | Confirm both depict the same official logo (BD-06); do not add a second logo source |
| `tavqen-fav.webp` (785 KB) | Monogram | brand icons 192/512 | Original | Oversized in design |
| Favicons (`favicon.ico/-64.png/.webp`) | | `favicon.svg`, icon PNGs | Original | Original set is more complete |
| `products/product1–4.jpg` (1280×720) | PDF/VPlayer promo graphics, website mock-ups | none | **Candidate** for home showcase | Rights/ownership confirmation (Phase 1 R-20) |
| `products/pdf-*.jpg` (8) | Genuine TAVQEN PDF screens | 1 generic screenshot attached to PDF | **Reuse** (upload to media library with alt text) | Owner confirms current version |
| `products/vplayer-*.jpg` (7) | Genuine VPlayer screens | none | **Reuse** | Lifecycle conflict (BD-07) |
| `ai-n8n-workflow.jpg` (514 KB) | AI workflow illustration | none | Optional for AI service | Optimise; contains "Gemini/LLM" labels — owner confirms |
| `Custom.avif`, `saas product.avif` | Mock-ups | none | Optional | Rename (spaces) |
| `mobile.avif`, `website.avif` | Unrelated app/agency site | — | **Do not use** | CF-4 |
| `products/product1–4.webp`, `public/projects/*.webp` | Unrelated third-party sites, brands, people | — | **Do not use** | CF-1 |
| `TavqenPdf/*`, `tavqenvplayer/*` (older copies) | Old screenshots | — | No | Superseded |
| Lucide icons (~60) | UI icons | `components/ui/Icon.tsx` internal set | Extend internal set with required glyphs, or add `lucide-react` (package change = Phase 3 decision) | No package change in Phase 2 |
| Inline social SVGs | X, LinkedIn, GitHub | `components/ui/SocialIcon.tsx` brand icons | Original | — |
| 3D assets (`public/models/*`), scene textures | Original 3D scenes | — | Keep until BD-14 | Credits in `docs/3D_ASSET_CREDITS.md` |
| Local media library (4 screenshots, no alt text, one person-named file) | Original | — | Review | D-4 |

**Missing genuine assets:** real project screenshots (per verified project), testimonial avatars (if any), product logos/icons as images (or keep code-drawn icon tiles with `accent_color`), a default OG image (`SiteSettings.default_og_image` empty; engine falls back to `/brand/tavqen-og.png`), team photos only if a team section is kept.

## 10. Content migration approach

1. Owner completes `BUSINESS_DECISIONS_REQUIRED.md`.
2. Editors enter approved content through the CMS (preview with `?preview=1`), not via scripts.
3. Seed only structural section definitions (keys + neutral headings).
4. Upload approved media with alt text; mark decorative images.
5. Run SEO audit; fix missing descriptions/alt/H1 before publishing.
