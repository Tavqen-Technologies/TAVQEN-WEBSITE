# Business Decisions Required

Decisions that only the business owner can make. They are **separated from technical decisions** (which this blueprint already makes — see §3). Each decision lists the options, the recommendation (where a technical recommendation is possible) and which workstreams it blocks.

Priority: **P1 = blocks Phase 3 start of the affected workstream** · P2 = needed before launch · P3 = can follow launch.

---

## 1. Decision register

| ID | Decision | Options | Recommendation | Blocks | Priority |
|---|---|---|---|---|---|
| **BD-01** | URL scheme | **A.** Keep existing URLs (`/about`, `/what-we-build`, `/projects`, `/contact`), rename nav labels, add `/what-we-build/<slug>` for services, 301 design aliases. **B.** Adopt design URLs (`/company`, `/services`, `/services/<slug>`, `/our-work`, `/start-a-project`) with 301s from old | **A** (preserves existing URLs and SEO records, least code). B is acceptable only if the site is confirmed not yet live and the owner prefers the design naming | WS-2 (service prefix), WS-5, WS-7 (service detail) | P1 |
| **BD-02** | Testimonials (5 in design: Asad R., Elena Rostova, David Chen, Sarah Jenkins, Marcus Sterling, with "Verified" chips and a 38% metric) | Provide genuine, consented testimonials (name, role, company, permission, optional photo) / Remove the section | Remove/hide until genuine testimonials exist; never label as "Verified" without evidence | Testimonials model (GAP-05), Home section | P1 |
| **BD-03** | Service lineup | Design's 5 (Mobile, Website, **AI**, Custom Software, Game) vs existing 8 (Web, Mobile, Custom Software, Game, UI/UX, Backend & API, Cloud, Digital Product) | Owner chooses; unpublish (do not delete) services that are dropped; confirm AI offering and service detail claims (timelines, metrics) | WS-7 services pages, WS-10 | P1 |
| **BD-04** | Careers: open roles and compensation | Confirm which roles are open (design lists 5; DB has "UI/UX Developer" part-time); whether to publish salary bands (₹8L–₹22L); "We're Hiring" / "Hiring" badge; perks claims | Publish only current roles; compensation only if approved | GAP-08 values, WS-7 careers, WS-10 | P1 |
| **BD-05** | Founding year and company story | Confirm "Founded in 2026 / Est. 2026" and story text | Show year only if confirmed | GAP-01 `founded_year`, Company hero/story | P2 |
| **BD-06** | Brand identity | (a) Palette: design `#0088CC/#00C4FF/#0B132B` vs current Ocean `#1261A0`/Cyan `#00CFE8`; (b) font: system stack vs Manrope/Inter vs other; (c) name: "Tavqen Technology" vs "TAVQEN Technologies" + legal name "TAVQEN Technologies Private Limited"; (d) logo file of record | Adopt design palette for the public site only (CMS keeps its tokens); keep self-hosted web fonts for consistent rendering; one display name + verified legal name | WS-1, footer legal line, Organization schema | P1 |
| **BD-07** | Product line and product claims | Which products are public (PDF, VPlayer, ImageTool, **VPN** not in design); statuses (design: VPlayer "Available" vs DB "In Development"); categories; feature claims ("22+ tools", phone-card claims OCR/e-Sign/8K/PiP); nav label "SaaS Products" vs "Products"; store links | Use genuine screenshots and detail-page feature lists; drop phone-card taglines; decide VPN visibility; label "Products" (apps are not SaaS) unless owner prefers design label | GAP-06 mapping, WS-7 products, WS-9 | P1 |
| **BD-08** | Client projects | Are GramSetu, Finora, MediCare, Shopora real client work? Client permission? Genuine screenshots? What to do with test projects "pdf"/"vpn" | Publish only evidenced projects with permission; never use the four design images | GAP-07 values, Our Work, Home work teaser, WS-9/10 | P1 |
| **BD-09** | Project inquiry form | Services: single type vs multi-select; add "AI" type; budget ranges in INR (design) vs USD (current); keep general/collaboration inquiry types; "Response within 24h" chip | Multi-select stored as `services` list + derived `project_type` (keeps CRM); INR ranges as approved; keep inquiry types available | GAP-11, WS-8 | P1 |
| **BD-10** | Job application form | Keep résumé required (backend today) or make optional; consent text; capture "experience level" | Keep résumé + consent (privacy, consistent pipeline); fold experience into the message or add an optional field | WS-8 | P1 |
| **BD-11** | Social profiles | Real X/LinkedIn/GitHub/other URLs | Show only real profiles (existing component hides empty) | Footer, Organization `sameAs` | P2 |
| **BD-12** | Legal pages | Privacy Policy, Terms (drafts exist), "Security" page (design link) | Write and publish Privacy + Terms before launch (forms collect personal data); Security page optional | Footer legal row, form consent copy | P2 (launch blocker) |
| **BD-13** | Environment & baseline ownership | Which database is authoritative (production/staging/local)? Approve committing the current uncommitted work (SEO engine, CRM, portal, migrations) as the Phase 3 baseline | Commit baseline first; run content reconciliation on the authoritative DB | WS-0 (everything) | P1 |
| **BD-14** | 3D scenes and Team section | Design has no 3D and no team block. Keep 3D anywhere? Keep About team section? | Remove 3D from page compositions (keep code until sign-off, then delete); team section only if real profiles will be published | WS-7 About, cleanup | P2 |
| **BD-15** | Footer badges & availability text | "Hiring", "App", "In Dev" chips; "Available for Q1 & Q2 Projects" (time-bound) | Badges optional; availability as editable, non-dated text | GAP-09, GAP-01 | P3 |
| **BD-16** | Operational & compliance claims | SOC-2, 99.99% uptime, 24/7 monitoring, SLA, NDA, response times (24h/48h), "senior engineering director", 99.95% crash-free, "100% source ownership", 10x output, 4.9 rating | Remove every claim not confirmed in writing | Service visuals, FAQ answers, form copy, Start-a-Project illustration | P1 for affected copy |
| **BD-17** | Contact channels & scheduling | WhatsApp number, office hours, "Book 15-Min Call"/"Live Scheduling" (no booking tool exists) | Show call/WhatsApp buttons from settings; rename booking CTA to "Call us" unless a booking tool is chosen | GAP-01 values, contact page | P2 |
| **BD-18** | Motion & fidelity | Keep inertial wheel scrolling? Auto-rotating sections? Reproduce *intended* design (uncompiled classes) or *rendered* screenshots? | No wheel hijack; auto-rotation with pause + reduced-motion stop; implement intended design where it improves quality (xs refinements, shadows), verified against screenshots | WS-1, WS-7, WS-11 | P2 |
| **BD-19** | Existing content not in the design | Home "Start here" grid, intro/studio/product-company, capabilities, philosophy; About introduction/philosophy/journey; What We Build technologies/methodology/related projects; Careers culture/approach/internships; Contact general/collaboration texts; Careers in main nav (design: footer only) | Hide (`is_visible=false`, data kept) rather than delete; keep Careers in main nav (better discoverability) unless owner prefers design | WS-3, WS-7 | P2 |

## 2. Content facts requiring explicit owner verification (cannot be inferred)

1. Four client projects and their images (CF-1) — **do not publish without verification**.
2. Five testimonials (CF-2) — **do not publish without verification**.
3. Certification/monitoring/SLA/NDA claims (CF-3).
4. Product images and feature claims (CF-4).
5. Founding year 2026 (CF-5).
6. Open roles and salaries (CF-6).
7. Official e-mail, phone, WhatsApp, location line, office hours.
8. Company display and legal names.
9. Service timelines, engagement models and metrics on service detail pages.
10. FAQ answers referencing stack, timelines, pricing models, support and IP terms.

## 3. Technical decisions already made in this blueprint (no owner action needed)

| Decision | Choice |
|---|---|
| Frontend foundation | Keep React 19 SPA; port design into new components; no design-repo code copy |
| Content storage | Extend existing models; short lists in `PageSection.items`; no page builder |
| SEO | Keep engine; register service route; no second SEO system |
| Forms | Keep existing endpoints, CRM hand-off and notifications |
| Links | Real anchors; no `?id=` URLs |
| Migrations | Additive only |
| CMS theme | Unchanged; design tokens scoped to the public site |
| Accessibility | Original standards (focus management, reduced motion, AA) apply to new components |
| Detail pages for jobs | Keep `/careers/<slug>` (JobPosting) alongside the design inspector |
| Duplicate mock-ups | Single `ServiceVisuals` module selected by `visual_type` |
