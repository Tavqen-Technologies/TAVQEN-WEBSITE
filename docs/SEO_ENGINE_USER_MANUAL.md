---
title: Tavqen Technology — SEO Engine Complete User Manual
version: 1.0
date: 25 November 2026
---

# About this manual

This manual teaches you how to use **the Tavqen SEO Engine** — the SEO workspace inside the Tavqen CMS (Content Studio) — to understand and improve the SEO of the Tavqen Technology website.

It is written for new and intermediate members of the SEO team and for anyone at Tavqen who needs to understand SEO. You do not need any previous SEO knowledge. Every technical word is explained the first time it appears, and Chapter 13 contains a glossary.

## How this manual was prepared

Everything in this manual was checked against the real system on 25 November 2026:

- **The application code** (backend and admin interface) is the source of truth for every screen, button, rule and calculation described here.
- **The screenshots** were taken from the real Tavqen CMS and the real Tavqen website running locally, using **an isolated copy of the development database** and a training account (`seo.training@tavqen.test`). The live data was never changed. Values you see in the screenshots — page names, findings, scores — are real values from that copy on that date. Your numbers will be different when you read this, because the website keeps changing.
- **One training task** was created in the isolated copy to photograph the task workflow (Chapter 8). It does not exist in the real system.
- There is **no production website address configured** in the project, so addresses in screenshots start with `http://localhost:5176` (the local development site). On the live website the same paths appear under the real domain.

## Version

| Item | Value |
|---|---|
| Manual version | 1.0 |
| Prepared | 25 November 2026 |
| Applies to | Tavqen CMS SEO workspace after the Phase 3 improvements |
| Audience | SEO team (beginner to intermediate) and all Tavqen staff who work with SEO |

## How to read this manual

- If you are completely new to SEO, read **Chapters 1 and 2** first.
- If you just need to do your daily work, start with **Chapter 3 (Dashboard)**, **Chapter 5 (Optimizing a page)** and **Chapter 12 (Daily routine)**.
- Use **Chapter 4** as a reference whenever you open a tab you are not sure about.
- **Chapter 7** lists every one of the 27 audit checks the engine runs.
- Warnings that can affect the public website look like this:

> **Warning:** A box like this means the action can change how Google sees the public website. Read it before you click.

## Important notes found while preparing this manual

These are real behaviours of the current system. They are repeated where they matter.

1. **The audit has 27 checks, not 26.** An earlier project report said 26; the code contains 27. Chapter 7 documents all 27.
2. **Known issue — saving an audit can fail.** If the same image is used more than once on one page and has no alt text, the engine produces identical "Image without alt text" findings for that page. When those findings are saved for the first time, the save fails with a server error. On the development data this affects the *Tavqen PDF* product page (one image is used as its logo, cover and screenshot). Until a developer fixes it, ask a developer to run the first audit, or add alt text to that image first (Chapter 14, problem 1).
3. **Internal links are counted only from CMS-managed links** (navigation, hero and section buttons, listings and related records). Links that are built into page templates — such as breadcrumbs or the standard "Contact us" button on product pages — are **not** counted (Chapter 4, Internal linking).
4. **Self-approval is possible.** A team member with publishing permission can submit a page and then approve and publish it themselves. The system does not require a second person. The team should agree its own rule (Chapter 8).
5. Some screens say "Only a super administrator can change…" or "Only administrators can…". In the current permission system these messages actually depend on **permissions** (for example `seo.manage_settings`), not on the job title. The SEO team role has these permissions by default (Chapter 2, Permissions).

# Chapter 1 — Understanding SEO

## 1.1 What SEO means

**SEO (Search Engine Optimization)** is the work of making a website easy for search engines such as Google and Bing to find, understand and show to the right people.

When someone types *"custom web app development company"* into Google, Google shows a list of pages. That list is called a **search engine results page (SERP)**. SEO is about making sure Tavqen's pages deserve to appear in that list, and that the way they appear makes people want to click.

SEO is not a trick and it is not a one-time task. It is ongoing care for:

- the words on our pages,
- the technical settings that tell search engines what to do,
- the way pages link to each other,
- and the quality of the information we publish.

## 1.2 Why SEO matters for Tavqen Technology

Tavqen is both a **software development studio** (we build web, mobile and custom software for clients) and a **product company** (we build our own tools such as Tavqen PDF, Tavqen VPlayer, Tavqen ImageTool and Tavqen VPN).

People looking for either of these usually start with a search:

- A startup founder searches *"mobile app development company India"*.
- A user searches *"merge pdf files desktop app"*.
- A job seeker searches *"UI/UX developer job"*.

If our pages are clear, well described and technically correct, search engines can show them for these searches. Visitors who arrive this way are called **organic traffic** — they came on their own, without paid advertising. Good SEO brings steady, free, relevant visitors over time.

## 1.3 How search engines discover and understand websites

Search engines use automated programs called **crawlers** (Google's is called *Googlebot*). A crawler visits pages, reads them, and follows the links it finds to discover more pages.

Search engines learn about our pages from:

- **links** between our own pages (internal links) and from other websites (backlinks),
- our **XML sitemap** — a file that lists the pages we want them to know about,
- tools such as **Google Search Console**, where a site owner can submit the sitemap.

On each page they read the **title**, the **meta description**, the **headings**, the text, image **alt text**, **structured data** and technical instructions such as **robots** directives and **canonical URLs**. Each of these is explained in this manual.

## 1.4 How Google Search works at a high level

Google's process has three stages:

| Stage | What happens | What it means for us |
|---|---|---|
| **1. Crawling** | Googlebot requests the page and reads its HTML. | The page must be reachable, not blocked by robots.txt, and linked from somewhere. |
| **2. Indexing** | Google stores what it understood about the page in its index (a huge library). A page can be crawled but *not* indexed. | The page must be allowed to be indexed (no `noindex`), be useful, and not be a duplicate of another page. |
| **3. Ranking** | When someone searches, Google picks the most relevant, trustworthy indexed pages and orders them. | Our page must answer the searcher's need better than competing pages. Hundreds of signals are involved, most of them outside our CMS. |

Only Google decides crawling, indexing and ranking. **Our SEO Engine cannot see Google's index or rankings.** It checks the things *we* control.

## 1.5 Types of SEO

| Type | What it covers | Example at Tavqen | Where in our engine |
|---|---|---|---|
| **On-page SEO** | Titles, descriptions, headings and content on each page. | Writing a clear title for the *What We Build* page. | Page optimization, Content audit |
| **Technical SEO** | Indexing settings, canonical URLs, redirects, sitemap, robots.txt, structured data. | Making sure draft legal pages stay out of the sitemap. | Page optimization → Indexing / Canonical, Redirect manager, Sitemap & robots, Structured data |
| **Content SEO** | Whether the content actually answers what people search for. | Explaining what Tavqen PDF does in plain words. | Partly: Keywords & guidance fields, editorial audit checks. The writing itself happens in the content editors. |
| **Image SEO** | Alt text, sensible file names, file size. | Describing a product screenshot for screen-reader users and image search. | Image SEO |
| **Internal linking** | How our own pages link to each other. | Linking the *vpn* project page to the *pdf* project page. | Internal linking, Page optimization → Internal linking |
| **Off-page SEO** | Backlinks from other websites, reviews, mentions, social media. | Another blog linking to Tavqen PDF. | **Not covered by our engine.** This happens outside the website. |

## 1.6 Important measurements explained

These words are often confused. Our system shows some of them and not others.

| Term | Meaning | Where it comes from | Shown in our engine? |
|---|---|---|---|
| **SEO score / Site hygiene** | Our own internal measure of how many pages are free of serious problems. | Calculated by our SEO Engine. | Yes — SEO overview, SEO reports |
| **Indexing** | Whether Google has stored a page in its index. | Only Google knows. | **No.** We only show whether a page *allows* indexing. |
| **Ranking** | The position of a page for a particular search. | Google, per search, per person, per location. | Only as *average position* from imported Search Console files. |
| **Organic traffic** | Visitors who arrived from unpaid search results. | Analytics tools (e.g. Google Analytics). | **No.** (A GA4 ID can be added in SEO settings, but reports are viewed in Google Analytics, not here.) |
| **Impressions** | How many times a page appeared in Google results. | Google Search Console. | Yes, from imported CSV files only |
| **Clicks** | How many times people clicked our result. | Google Search Console. | Yes, from imported CSV files only |
| **CTR (Click-through rate)** | Clicks ÷ impressions × 100. If a page was seen 1,000 times and clicked 20 times, CTR is 2%. | Google Search Console. | Yes, from imported CSV files only |
| **Average position** | The average ranking position of our result (1 = top). | Google Search Console. | Yes, from imported CSV files only |

> **Important:** A high internal SEO score does **not** guarantee good Google rankings or traffic. The score tells us our pages are technically tidy and well described. Rankings also depend on competition, content quality, backlinks, user behaviour and many other factors we cannot measure here. A score of 100 means "no serious problems we can detect", not "we will rank first".

**Example:** The Tavqen PDF page could have a perfect title, description and alt text (good internal score) but still rank low for *"pdf editor"* because thousands of large, well-known PDF tools compete for that search. A more specific search such as *"lightweight desktop pdf merge tool"* may be more realistic.

# Chapter 2 — Introduction to Tavqen's SEO Engine

## 2.1 What our SEO Engine is

The SEO Engine is the **SEO** section of the Tavqen CMS. You find it in the left sidebar under the **SEO** group after signing in at `/admin/login`.

![Figure 1. The SEO group in the CMS sidebar (shown for an SEO team account). The list continues below Search performance with SEO reports and SEO settings — the sidebar scrolls.](images/seo-manual/nav-seo-sidebar.png)

The SEO group contains these tabs (in sidebar order):

| # | Tab | One-line purpose |
|---|---|---|
| 1 | SEO overview | Dashboard: site condition, what needs attention, progress, your work. |
| 2 | Page optimization | List of every public page and the editor for each page's SEO. |
| 3 | Bulk import & export | Edit SEO for many pages using a spreadsheet (CSV). |
| 4 | Content audit | The 27 automatic checks and the findings they produced. |
| 5 | SEO tasks | Assign, track and review SEO work. |
| 6 | Redirect manager | Send visitors from old addresses to new ones (301/302/410). |
| 7 | Sitemap & robots | See the XML sitemap and edit robots.txt. |
| 8 | Structured data | Inspect the JSON-LD the site outputs for each page. |
| 9 | Image SEO | Alt text, file names, size and usage of every image. |
| 10 | Internal linking | How pages link to each other, with suggestions. |
| 11 | Search performance | Import and analyse Google Search Console CSV exports. |
| 12 | SEO reports | Period reports with CSV export and print/PDF. |
| 13 | SEO settings | Site-wide defaults, robots defaults, organization data, verification tokens. |

## 2.2 Why we built it, and what problems it solves

Before the engine, page titles and descriptions were scattered across content editors, nobody could see which pages had problems, and there was no record of who changed what. The engine solves this by:

- giving **every public page one SEO record** with clear fallbacks, so no page is ever left without a title or canonical URL,
- **checking the site automatically** (the content audit) and explaining each problem, why it matters and how to fix it,
- adding a **review workflow**, so SEO changes are checked before they go live,
- keeping a **history** of every SEO change,
- letting the team **assign and track work** (tasks) and **measure progress** (reports),
- bringing **real Google Search Console numbers** into the same place (by CSV import).

## 2.3 How the SEO Engine connects to the real website pages

Every public page of the website is an **entry** in the engine. The engine builds its list of pages ("the inventory") from the CMS content:

| Page type (as labelled in the engine) | Address pattern | Example on our site |
|---|---|---|
| Page | fixed addresses | `/`, `/what-we-build`, `/products`, `/projects`, `/about`, `/careers`, `/contact` |
| Product | `/products/<slug>` | `/products/tavqen-pdf` |
| Project | `/projects/<slug>` | `/projects/vpn` |
| Job opening | `/careers/<slug>` | `/careers/uiuxdev` |
| Legal page | `/legal/<slug>` | `/legal/privacy-policy` (currently a draft) |
| Custom path | any other path that has an SEO record | — |

For each page, the engine decides the final title, description, image, canonical URL and robots directives in a fixed order:

1. **Your published SEO value** for that page (from Page optimization), if there is one.
2. Otherwise **the content's own value** — for example the product name, the project summary, or the page's own SEO fields in *Website content*.
3. Otherwise the **site-wide defaults** from SEO settings.

The result is written into the public page's HTML (the `<title>`, `<meta name="description">`, `<link rel="canonical">`, robots meta tag, Open Graph and X tags, and JSON-LD). The sitemap and robots.txt are generated from the same data **on every request**, so they are always current.

```
 Website content (pages, products, projects, jobs, legal)
            │  provides names, summaries, images, hero titles
            ▼
 SEO Engine  ──  your published SEO values (Page optimization)
            │  ──  site-wide defaults (SEO settings)
            ▼
 Effective metadata for every page
            ├──► public page HTML: title, description, canonical, robots, social tags, JSON-LD
            ├──► /sitemap.xml   (published, indexable pages only)
            └──► Content audit  (27 checks on the same data)
```

> **Key rule:** Only **published** SEO values reach the website. Saving a draft or submitting for review changes nothing on the public site until someone with publishing permission publishes it.

## 2.4 The four kinds of data you will see

This is the most important idea in the whole manual. Our screens mix four different kinds of information, and each panel is labelled with a small **source tag**:

| Kind | Source tag on screen | What it is | When it changes |
|---|---|---|---|
| **Live SEO checks** | `SEO engine · live` | Calculated *right now* from published content and settings. | Every time you open the screen. |
| **Saved audit records** | `Saved records` | Findings stored when someone clicked **Run & save audit**, plus their status (open, resolved, ignored) and history. | Only when an audit is saved or a team member changes an issue. |
| **SEO task records** | (on the SEO tasks screen) | Work items the team created: who does what, by when, and the review. | When the team updates them. |
| **Search Console imports** | `Search Console import` | Clicks, impressions, CTR and positions from CSV files exported from Google Search Console. | Only when someone imports a new file. |

**Why it matters:** if you fix a page, the *live* check improves immediately, but the *saved* issue stays "Open" until the next audit is saved (or until you mark it resolved and the system confirms it is fixed). Search Console numbers do not change at all until a new export is imported — and Google itself needs days or weeks to notice changes.

## 2.5 What the engine checks automatically, and what still needs a person

**Automatic (the engine does it for you):**

- Builds the title, description, canonical URL, robots tag, social tags and structured data for every page.
- Generates the sitemap and serves robots.txt.
- Runs 27 audit checks (Chapter 7): missing or duplicate titles/descriptions, missing alt text, broken internal links, redirect chains and loops, noindex on published pages, invalid canonicals, and more.
- Flags image problems (missing, generic or repeated alt text, large files, unclear file names, unused images).
- Counts internal links between pages and suggests related pages.
- Confirms an issue is really gone before accepting "Resolved".

**Needs a human decision:**

- Writing good titles, descriptions and alt text (the engine only measures length and duplicates).
- Choosing which search topic a page should target (the **Focus query**).
- Deciding whether a `noindex` or a custom canonical is intentional.
- Deciding where internal links help the reader — the engine never inserts links.
- Interpreting Search Console data and planning work.
- Reviewing and approving changes.

## 2.6 Important limitations

| The engine **does not** … | Why | What to use instead |
|---|---|---|
| Fetch pages over the internet or test page speed | It reads CMS data directly. | Google PageSpeed Insights, Lighthouse |
| Check external links or backlinks | They are outside our website. | Search Console "Links" report, third-party tools |
| Know whether Google has indexed a page | Only Google knows. | Search Console "URL inspection" and "Pages" reports |
| Track keyword rankings automatically | No rank-tracking service is connected. | Imported Search Console data (average position) |
| Connect directly to Google Search Console | **Not currently available** — the Google OAuth connection is not built. The screen shows "Not connected". | CSV import (Chapter 9) |
| Count links inside page templates | Only CMS-managed links are read. | Check the public page manually |
| Insert links or change content automatically | By design, every change is a human decision. | Edit the content yourself |

## 2.7 Permissions

Access is controlled by the team permission system. These SEO permissions exist:

| Permission | Allows |
|---|---|
| `seo.view` | Open every SEO screen, read tasks, internal linking and reports. |
| `seo.edit` | Edit page SEO drafts and image alt text, submit pages for review, preview CSV imports, comment on tasks, move your own tasks to review. |
| `seo.publish` | Publish and approve page SEO, change technical fields (indexing, canonical, custom JSON-LD), run and save audits, assign and ignore issues, manage redirects, apply bulk imports, import Search Console files, create/assign/complete tasks. |
| `seo.export` | Download the bulk SEO CSV export. |
| `seo.manage_settings` | Change SEO settings and robots.txt. |

Default access by role:

| Role | Default SEO permissions |
|---|---|
| Super admin, Admin | All |
| **SEO team** | **All five** (view, edit, publish, export, manage settings) |
| Content team | view, edit |
| Editor | view, edit, export |
| Sales team, Support team | none |

Administrators can grant extra permissions to individual people. The backend checks permissions on every action; hiding a button is only a convenience.

# Chapter 3 — Complete SEO Dashboard Guide

**Where:** SEO → **SEO overview** (`/admin/seo`).

The SEO overview is the first screen you should open every day. It answers four questions: *How healthy is the site? What needs work? Is the team making progress? What is mine to do?*

![Figure 2. The top of the SEO overview with real data from the development copy. The header shows when the last audit was saved and whether any Search Console data has been imported.](images/seo-manual/overview-top.png)

## 3.1 The header

| Element | What it does |
|---|---|
| **Reports** | Opens SEO reports (Chapter 11). |
| **Content audit** | Opens the list of saved findings (Chapter 4.4). |
| **Run & save audit** | (needs `seo.publish`) Runs all 27 checks and **saves** the findings so they can be tracked. Fixed issues are resolved automatically; issues that came back are reopened. |
| *Last saved audit* | Date and time of the most recent saved audit. |
| *Search Console data* | Whether any Search Console file has been imported, when, and up to which date. "none imported" means the Search performance screen has no Google data. |

![Figure 3. After clicking Run & save audit, a confirmation shows how many findings were recorded.](images/seo-manual/overview-audit-saved.png)

> **Known issue:** On the development data, the very first save can fail with a server error because of repeated alt-text findings on the Tavqen PDF page (see "Important notes" and Chapter 14). The screenshot above was taken after a workaround in the isolated copy.

## 3.2 Site hygiene

![Figure 4. Site hygiene panel. In the development copy: 50/100 — 7 of 14 indexable pages have no critical or warning finding.](images/seo-manual/overview-hygiene.png)

1. **What it is:** Our internal health score.
2. **Why it exists:** To give one honest number for "how many of our pages have no serious problems".
3. **What it shows:** A score out of 100 and "*X of Y indexable pages have no critical or warning finding*".
4. **How it is calculated:** *Indexable published pages with no critical or warning finding ÷ all indexable published pages × 100.* Click **How it's calculated** to see this formula on screen. Redirect findings do not count against pages. Improvement and informational findings do not lower the score.
5. **How to interpret it:** 50 means half of our indexable pages have at least one critical or warning finding. It is **not** a Google score and does not predict rankings.
6. **What to do:** Open **Needs attention** below and fix warnings and critical findings first — those are the only ones that move this score.
7. **Tavqen example:** In the copy, the score is 50 because seven pages — Home, Tavqen PDF, Tavqen ImageTool, Tavqen VPlayer, Tavqen VPN, vpn and pdf — have a warning (missing alt text or a description that falls back to the site default).

## 3.3 Findings now

![Figure 5. Findings now: live counts per severity, plus the number of tracked issues that have been resolved.](images/seo-manual/overview-findings.png)

1. **What it is:** A live count of every finding, grouped by severity.
2. **Why:** To see at a glance how serious the current problems are.
3. **Shows:** Four rows — **Critical** (*Breaks indexing or is clearly wrong. Fix first.*), **Warning** (*Likely hurts visibility or usability.*), **Improvement** (*Editorial or technical polish.*), **Informational** (*Worth knowing; may be intentional.*) — and **Resolved tracked issues**.
4. **Calculated:** Live from the same 27 checks (not from the last saved audit). The "Resolved" number comes from saved records.
5. **Interpret:** Critical must always be 0 on a healthy site. Warnings are the main daily work. Improvements are polish. Informational items may be intentional.
6. **Action:** Click a row to open the Content audit filtered by that severity.
7. **Example:** The copy shows Critical 0, Warning 12, Improvement 20, Informational 15. The 15 informational items are mostly "No target query planned" — one per page that has no Focus query yet.

## 3.4 My work

![Figure 6. My work: your open tasks (with overdue count), issues and pages assigned to you, and tasks waiting for review across the team.](images/seo-manual/overview-mywork.png)

1. **What it is:** Your personal to-do summary.
2. **Why:** So you never have to search for what is yours.
3. **Shows:** **Open tasks** (and how many are overdue), **Issues assigned** to you, **Pages assigned** to you, **Tasks in review** (whole team), and your next tasks with due dates.
4. **Calculated:** From saved task, issue and page records.
5. **Interpret:** A red "Overdue" means a task's due date has passed and it is not completed.
6. **Action:** Click **My tasks →** or any number to open the filtered list.
7. **Example:** The training account had no assigned work when this was captured, so all values are 0.

## 3.5 Needs attention

![Figure 7. Needs attention: live findings grouped by type, most serious first, with the recommended fix and the affected pages as clickable chips.](images/seo-manual/overview-attention.png)

1. **What it is:** The most important work list on the dashboard.
2. **Why:** It turns dozens of individual findings into a short list of problem types, ordered by seriousness.
3. **Shows:** For each problem type: severity badge, title (e.g. *Image without alt text*), number of pages affected, the recommended action, and up to six affected pages as chips. **Open →** takes you to the right place to fix it.
4. **Calculated:** Live. Informational findings are left out (they are in the Content audit).
5. **Interpret:** Work from the top down. The first group is always the most severe.
6. **Action:** Click a page chip to go straight to where it is fixed, or **Open →** for the full list. For example, *Image without alt text* opens Image SEO filtered to images missing alt text; redirect problems open the Redirect manager.
7. **Example:** In the copy, the first group is **Warning · Image without alt text · 4 pages** (`/`, `/products/tavqen-pdf`, `/projects/pdf`, `/projects/vpn`), followed by **Duplicate meta description** on the four product pages.

## 3.6 Progress

![Figure 8. Progress, with "How these are counted" expanded. Every number has a written definition.](images/seo-manual/overview-progress.png)

1. **What it is:** The team's progress, measured from saved records.
2. **Why:** To see whether SEO work is actually moving forward.
3. **Shows and how each is counted** (these are the exact definitions shown on screen):

| Metric | Definition |
|---|---|
| **Pages optimized** | Published pages that currently have a published, page-specific SEO title **and** meta description (own values, not fallbacks). |
| **Content audit worked through** | Tracked issues that are resolved or deliberately ignored (with a reason) ÷ all tracked issues. |
| **Image SEO** | Images used on published pages that have alt text or are marked decorative ÷ all images used on published pages. |
| **Issues resolved** | Tracked issues whose resolution was verified (no longer detected by a saved audit, or confirmed absent by a re-check when a team member marked it resolved) — in the last 30 days, plus the total. |
| **Issues remaining** | Tracked issues with status Open or In progress. |
| **Pages reviewed** | SEO records approved or published during the last 30 days (from the activity log). |
| **Pending reviews** | SEO records waiting for a reviewer (Needs review) or approved but not yet published. |

4. **Interpret:** These numbers describe *our work*, not Google results. "0 of 14 pages optimized" means no page yet has its own published SEO title and description — it does not mean the pages are invisible.
5. **Action:** Use **Pending reviews** to see what needs a reviewer; use **Issues remaining** to plan work.
6. **Example:** In the copy, Pages optimized is 0 of 14 and Image SEO is 0 of 4, because no SEO record has been published yet and none of the four images has alt text.

## 3.7 Findings over time

![Figure 9. Findings over time: one bar per saved audit, coloured by severity. With few saved audits, there are few bars.](images/seo-manual/overview-trend.png)

1. **What it is:** A bar chart of the total findings in each of the last 12 saved audits.
2. **Why:** To see whether the number of problems is going down.
3. **Calculated:** From the counts stored with each saved audit. Hover over a bar to see the date and counts.
4. **Interpret:** Bars getting shorter = fewer findings. Only saved audits appear, so save an audit regularly (weekly) to get a useful trend.
5. **Note:** Because of the known duplicate-image issue, a saved audit's count can include the same image finding more than once.

## 3.8 Data sources

![Figure 10. Data sources: which numbers come from the live engine, from saved records and from Search Console imports, and what is not available.](images/seo-manual/overview-sources.png)

This panel reminds everyone where each number comes from (see Section 2.4) and lists what the system cannot see: Google's actual index and crawl status, live rankings beyond imported reports, page speed and external backlinks. If robots.txt blocks a published page, a yellow **robots.txt** warning appears here with a link to Sitemap & robots.

## 3.9 Page metadata at a glance

![Figure 11. Page metadata at a glance: ten quick counts, each linking to the relevant list.](images/seo-manual/overview-cards.png)

| Card | Meaning |
|---|---|
| Published pages | Public addresses the site serves. |
| With dedicated SEO metadata | Pages with a published SEO record or a content SEO title. |
| Without a dedicated SEO title | Pages using their plain name as the search title. |
| Missing own description | Pages with no description, or only the site default. |
| Custom canonical URLs | Pages with a manually set canonical. All others get a self-referencing canonical automatically. |
| Excluded from search (noindex) | Pages that are noindex (includes drafts and private pages). |
| Pages with images missing alt text | Decorative images are excluded. |
| Pages with duplicate titles / descriptions | Same value as another page. |
| Pages needing attention | Any critical or warning finding. |

Below the cards: a reminder that every page automatically has a self-referencing canonical URL, and the number of active redirects. If any pages are waiting for review, a **Waiting for review** list appears at the bottom.

## 3.10 What to check first every day

1. **Findings now → Critical.** It must be 0. If not, fix it today.
2. **My work.** Open overdue tasks first.
3. **Needs attention.** Take the top group.
4. **Pending reviews** (if you review). Approve or send back.
5. Glance at the header: when was the last audit saved? If it is older than a week, save a new one (or ask someone with publish permission).


# Chapter 4 — Every SEO Tab Explained

Each section follows the same pattern: **A.** what the tab is, **B.** why we need it, **C.** where it fits in the workflow, **D.** the interface, **E.** step-by-step use, **F.** a real Tavqen example, **G.** common mistakes, **H.** expected result.

## 4.1 SEO overview

The dashboard is covered in full in Chapter 3. In short:

- **A/B.** The starting point that summarises site health, work and progress.
- **C.** Open it first every day and after every saved audit.
- **D.** Header actions, Site hygiene, Findings now, My work, Needs attention, Progress, Findings over time, Data sources, Page metadata at a glance, Waiting for review.
- **E.** Read top to bottom; click any number to drill down.
- **F.** "Image without alt text — 4 pages" leads straight to Image SEO.
- **G.** Treating the hygiene score as a Google ranking.
- **H.** You know what to work on today in under two minutes.

## 4.2 Page optimization

### A. What is this tab?

The list of **every public address** the website can serve, showing the title and description search engines currently receive, plus the editor for each page's SEO.

### B. Why do we need it?

This is where page titles, meta descriptions, indexing, social sharing, canonical URLs and structured data are managed — the core of on-page and technical SEO.

### C. Where does it fit?

Use it whenever a finding, task or report points at a specific page, and when a new page or product is published.

### D. Interface — the page list

![Figure 12. Page optimization list: page, the current search title and description (in search-result style), indexing, completeness, SEO status and open issues.](images/seo-manual/pages-list.png)

**Header buttons**

- **Export CSV** — downloads all pages' SEO (same file as Bulk import & export).
- **Import CSV** — opens Bulk import & export.

**Filters**

| Filter | Options |
|---|---|
| Search | Searches page name, path, title and focus query. |
| Page type | All types, Pages, Products, Projects, Job openings, Legal pages, Custom paths |
| Content status | Any status, **Published** (default), Draft, Archived |
| SEO status | Any SEO status, Using defaults, SEO draft, Needs review, Approved, SEO published |
| Quick filter | All pages, With open issues, With critical issues, No focus query, Not in sitemap, **Incomplete SEO**, Assigned to me |

**Columns**

| Column | Meaning |
|---|---|
| (checkbox) | Select pages to assign (only with `seo.publish`). |
| Page | Name, path, type and content status (Published/Draft). Click to open the editor. |
| Search title & description | What search engines receive *now* (the live, published values with fallbacks). "No description" in orange means none at all. "Focus:" shows the recorded focus query. |
| Indexing | The robots directives (e.g. *index, follow*) and whether the page is in the sitemap (and why not). |
| Completeness | "X/Y checks" with a bar. Checks: page-specific SEO title, own meta description, target query recorded, indexable, and — for products, projects, jobs and legal pages — a page-specific social image. Uses **published** values. Hover to see what is missing. |
| SEO status | **Defaults** (no SEO record yet), **Draft**, **Needs review**, **Approved**, **Published**. "Unpublished changes" means a saved draft differs from what is live. Shows who the page is assigned to. |
| Issues | Open critical, warning and improvement findings from the **last saved audit**. |

**Assigning pages** (needs `seo.publish`): tick pages, choose a person in the blue bar that appears, click **Assign**. Choose "Nobody (clear)" to remove the assignment.

### D. Interface — the page editor

Click a page name to open its editor.

![Figure 13. The page editor for the real Tavqen PDF product page. (1) The workflow bar shows the SEO status and the action buttons. (2) The section list on the left switches between the nine editor sections. Annotations added for this manual.](images/seo-manual/editor-search-appearance.png)

**Top of the editor**

- **← Page optimization** — back to the list.
- Page name, type and path.
- **View page** — opens the public page in a new tab (only for public pages).
- **Edit content** — opens the content editor for that page/product/project (where you change headings, text and images).

**The workflow bar** (Figure 13, marker 1)

| Element | Meaning |
|---|---|
| SEO status | Defaults / Draft / Needs review / Approved / Published |
| Content | Whether the page content itself is Published or a Draft |
| Changes not live yet | A saved draft differs from what is live |
| Assigned to … / Published … by … | Who is responsible and the last publication |
| **Discard changes** | Puts the working copy back to what is live (or empty if never published). |
| **Save draft** | Saves your edits. Nothing changes on the website. |
| **Submit for review** | Saves and sets the status to *Needs review* so a reviewer can check it. |
| **Request changes** | (reviewers, when *Needs review*) Sends the page back to *Draft*. |
| **Approve** | (reviewers, when *Needs review*) Marks it approved. Still not live. |
| **Save & publish** | (reviewers only) Saves and makes the values **live** on the website immediately. |

If you do not have publishing permission, a note explains: *"You can edit and submit SEO changes. An administrator reviews and publishes them; nothing you save reaches the live site until then."*

**The nine sections** (Figure 13, marker 2)

**1. Search appearance** — the **SEO title** and **Meta description** fields.

- Leave a field empty to use the fallback shown under it (e.g. *Fallback: "Tavqen PDF" (Product name)*).
- The title template from SEO settings (`{title} | {site_name}`) is applied automatically, so do **not** type "| Tavqen Technology" yourself.
- A length guide appears under each field: title guide **30–60 characters**, description guide **70–160 characters**, counted on the full title including the site name.
- Under the description, a warning such as *"Fallback: none — the site default description would be used, which duplicates other pages"* tells you the page needs its own description.
- **Search result preview** — an approximate Google result that updates as you type.

**2. Keywords & guidance**

![Figure 14. Keywords & content guidance: planning fields that are never output as a meta keywords tag.](images/seo-manual/editor-keywords.png)

- **Focus query** — the main search the page is meant to answer (e.g. *desktop pdf editor*). Planning only; it is not published as a keyword tag. Recording one removes the "No target query planned" finding.
- **Secondary queries or topics** — comma separated.
- **Team notes** — "Internal only — never shown on the website."
- When a Focus query is typed, an **Editorial check** appears: it shows ✓ or ○ for whether the **SEO title**, **Meta description** and **Main heading (H1)** mention every word of the topic. It is a writing aid only — "write naturally for people. Repeating words does not improve rankings."

**3. Indexing**

![Figure 15. Indexing & crawling: controls the page's robots meta tag.](images/seo-manual/editor-indexing.png)

- **Allow search engines to show this page (index)** — unticking adds `noindex`.
- **Let search engines follow links on this page (follow)** — unticking adds `nofollow`.
- **Max snippet**, **Max image preview**, **Max video preview** — advanced limits on how Google may show the page.
- **Live robots tag now** — what the public page outputs today.
- Draft content is always noindex and out of the sitemap; a yellow note says so.
- If "Discourage indexing" is on in SEO settings, a red note warns that every page is noindex.

> **Warning:** These are **technical fields**. Only people with `seo.publish` can change them (others see *"Only administrators can change indexing settings."*). Publishing a change that adds noindex, nofollow, a "no snippet" limit, or a canonical pointing elsewhere opens a **"Confirm a high-impact SEO change"** dialog that explains the effect. Read it carefully.

**4. Social sharing**

![Figure 16. Social sharing: Open Graph and X (Twitter) fields with share previews.](images/seo-manual/editor-social.png)

- **Open Graph** (LinkedIn, Facebook, Slack, WhatsApp): title, description, image.
- **X (Twitter)**: card type (*Default (large image)*, *Summary with large image*, *Summary (small image)*), title, description, image.
- Empty fields fall back to the search title, description and the content image.
- **Share previews** — approximate previews for LinkedIn/Facebook/Slack and X.

**5. Canonical & URL**

![Figure 17. Canonical & URL: the page URL, an optional custom canonical, and the live canonical now.](images/seo-manual/editor-canonical.png)

- **Page URL** — the page's own address.
- **Custom canonical URL** — leave empty in almost all cases. Every page automatically gets a canonical pointing to itself.
- **Live canonical now** — what the public page outputs.
- Technical field (needs `seo.publish`).

**6. Structured data**

![Figure 18. Structured data (JSON-LD) for Tavqen PDF: the generated SoftwareApplication and BreadcrumbList blocks, warnings, and the Custom JSON-LD field.](images/seo-manual/editor-structured-data.png)

- Shows the JSON-LD blocks generated automatically from the content (expand each to read it) and any warnings.
- **Validate & preview** checks your custom JSON-LD before saving.
- **Custom JSON-LD** — only for information that is true and visible on the page. A custom block **replaces** a generated block of the same `@type`. Technical field (needs `seo.publish`).

**7. Internal linking** — see Figure 33 in Section 4.10. Shows **Links pointing here**, **Links from this page**, and **Linking opportunities**.

**8. Audit findings**

![Figure 19. Audit findings for this page, from the last saved audit, with a link to manage them in Content audit.](images/seo-manual/editor-audit-findings.png)

The number next to *Audit findings* in the section list is the count of unresolved findings for this page.

**9. Revision history**

![Figure 20. Revision history: last edited, submitted, approved and published, plus every recorded change.](images/seo-manual/editor-revision-history.png)

Shows every save, review step and publication of this page's SEO, with who did it and what changed.

### E. Step-by-step: change a page's title and description

1. SEO → **Page optimization**. Use the search box to find the page.
2. Click the page name.
3. In **Search appearance**, read the current fallbacks and audit findings.
4. Type a new SEO title (without the site name) and a meta description. Watch the length guide and the preview.
5. Optional: in **Keywords & guidance**, record the Focus query.
6. Click **Save draft** to keep working, or **Submit for review** when ready.
7. A reviewer opens the page and clicks **Approve** and then **Save & publish** (or **Request changes**).
8. Click **View page** and check the browser tab title / page source.
9. In Content audit, mark the finding resolved (the system re-checks it) or wait for the next saved audit to resolve it automatically.

### F. Real Tavqen example

The Tavqen PDF product page (Figure 13) has SEO status **Defaults** ("Using content defaults — nothing saved yet"). Its title falls back to the product name, *Tavqen PDF*, and its description falls back to the **site default description**, which is shared by other product pages. The editor warns about this in orange, and the page shows **4** audit findings. Writing a product-specific description fixes the "Duplicate meta description" warning. Chapter 6 works through this page in detail.

### G. Common mistakes

- Typing "| Tavqen Technology" in the title — the template already adds it.
- Clicking **Save draft** and expecting the website to change. Only **Save & publish** changes the website.
- Setting a custom canonical "to be safe". Leave it empty unless pages really duplicate each other.
- Unticking *index* on a page you want people to find.
- Writing the same description on several pages.

### H. Expected result

After publishing, the public page's `<title>` and description change immediately; the Completeness bar fills up; the related findings disappear on the next saved audit; the revision history records the change.

## 4.3 Bulk import & export

### A. What is this tab?

A three-step screen to edit SEO for many pages using a spreadsheet (CSV file).

### B. Why do we need it?

When dozens of pages need new titles or descriptions, editing a spreadsheet is faster than opening each page.

### C. Where does it fit?

For larger clean-up projects (for example after a content audit). For one or two pages, use Page optimization instead.

### D. Interface

![Figure 21. Bulk SEO import & export: 1. Export, 2. Upload changes, 3. Review and confirm.](images/seo-manual/bulk-start.png)

**1. Export** — **Download CSV** downloads every page with its current SEO values (needs `seo.export`). Use it as the template.

**2. Upload changes**

- Columns: `path` (required), `seo_title`, `meta_description`, `canonical_url`, `focus_keyword`, `secondary_keywords` (separated by `;`), `og_title`, `og_description`, `noindex`, `nofollow`, `notes`. Informational columns from the export (`page`, `type`, `status`, `workflow_status`, `effective_title`, `effective_description`) are allowed and ignored.
- **Blank cells never change anything.** Write `[clear]` to empty a field.
- `noindex`/`nofollow` accept yes/no.
- **CSV file (UTF-8)**, at most 2 MB and 1,000 rows.
- **Existing values:** *Only fill empty fields* (default — safe) or *Replace with file values*.
- **Preview changes** — validates the file and shows what would change. Nothing is saved.

**3. Review and confirm**

![Figure 22. The preview after uploading a file that changes one cell: the Tavqen PDF meta description (empty → new text). This was a preview only; it was not applied.](images/seo-manual/bulk-preview.png)

- A summary: rows, rows with changes, rows with errors.
- One line per row with the page and each change (*from → to*), errors, skipped fields and warnings (e.g. two rows with the same SEO title).
- Tick the rows to apply, then **Apply N pages** (needs `seo.publish`). Without it you see *"You can preview a file; an administrator applies imports."*
- **Imported values become SEO drafts marked "Needs review"; nothing goes live until published.**

### E. Step-by-step

1. Click **Download CSV**. Open it in a spreadsheet program.
2. Edit only the columns you need. Leave other cells blank.
3. Save as **CSV UTF-8**.
4. Choose the file, keep *Only fill empty fields* unless you mean to overwrite, click **Preview changes**.
5. Read every row. Fix errors in the file and preview again.
6. Tick the rows and click **Apply**.
7. Go to Page optimization (filter SEO status → *Needs review*), review each page and publish.

### F. Real Tavqen example

Figure 22: the export was opened, the Tavqen PDF row's `meta_description` cell was filled with a product-specific sentence, and the preview showed exactly one change on one row with no errors.

### G. Common mistakes

- Saving the file in a non-UTF-8 format (special characters break).
- Using *Replace with file values* with an old export — this can overwrite newer work.
- Changing `path` values (the row then matches no page and shows "No page at this path").
- Expecting the changes to be live after **Apply** — they are drafts until reviewed and published.
- Technical columns (`canonical_url`, `noindex`, `nofollow`) need publishing permission; otherwise the row shows an error.

### H. Expected result

The selected pages get SEO drafts with status *Needs review*, recorded in each page's revision history with source "csv import".

## 4.4 Content audit

### A. What is this tab?

The list of **saved findings** from the 27 audit checks, grouped by check, with tools to track, assign, ignore and resolve them.

### B. Why do we need it?

It turns automatic checks into trackable work. Each finding explains what is wrong, why it matters and how to fix it.

### C. Where does it fit?

Weekly: save an audit and work through the findings. Daily: pick up findings assigned to you.

### D. Interface

![Figure 23. Content audit with the real saved findings: status tabs with counts, filters, and findings grouped by check.](images/seo-manual/audit-top.png)

- **Run audit now** (needs `seo.publish`) — runs and saves the audit (same as on the overview).
- Information line: when the last audit ran, who ran it, how many published pages were scanned, and the limitations (it reads CMS data directly; it does not fetch pages, test external links or know what Google has indexed). It also explains that marking a finding resolved re-checks it first.
- **Status tabs with counts:** Open, In progress, Resolved, Ignored, All.
- **Filters:** search (press Enter), severity, issue type (all 27 checks), page type (including *Redirects*), assignee ("Anyone" or a team member).
- **Groups:** each check appears once with its severity, category (*validation*, *technical* or *editorial*), number of findings, **Why it matters** and **Recommended action**.
- **Each finding row:** page name and path, content status, the specific message, *First seen* and *last detected* dates, and:
  - **Fix** — opens the place where the problem is fixed (content editor, Image SEO, Redirect manager…).
  - **Page SEO** — opens the page editor.
  - **Create task** (needs `seo.publish`) — creates a task linked to this finding (Chapter 8).
  - **Status** dropdown — Open, In progress, Resolved, Ignored.
  - **Assignee** dropdown (needs `seo.publish`).

**Status rules**

| Status | How it is set | Rule |
|---|---|---|
| Open | Automatically when a saved audit detects the problem. Also when a resolved problem comes back. | — |
| In progress | Any team member, to show someone is working on it. | — |
| Resolved | Automatically when a saved audit no longer detects it; **or** manually — but the server **re-runs the checks first** and refuses if the problem is still there. | You cannot "resolve by clicking". |
| Ignored | Only with `seo.publish`, and **a reason is required**. | Ignored findings stay ignored in future audits. |

![Figure 24. Trying to mark a finding "Resolved" while the problem still exists: the server refuses — "The audit still detects this issue. Fix it on the page (and publish the SEO changes), then mark it resolved."](images/seo-manual/audit-resolve-refused.png)

### E. Step-by-step

1. Click **Run audit now** (or ask a reviewer) so the list is current.
2. Open the **Open** tab. Filter by severity **Critical**, then **Warning**.
3. For each group, read *Why it matters* and *Recommended action*.
4. Click **Fix** or **Page SEO** and make the change; publish it.
5. Come back and set the status to **Resolved**. If the system refuses, the problem is not fully fixed (or the SEO change was saved but not published).
6. For work that will take time, set **In progress** or click **Create task**.
7. If a finding is intentional (for example a page that must stay noindex), set **Ignored** and write the reason.

### F. Real Tavqen example

Figure 24 shows the group **Duplicate meta description** with four real findings — Tavqen ImageTool, Tavqen PDF, Tavqen VPlayer and Tavqen VPN all use the site default description. Marking Tavqen PDF as resolved was refused because the page still has no description of its own.

### G. Common mistakes

- Forgetting to **publish** the SEO change before resolving.
- Ignoring findings without a meaningful reason.
- Expecting new problems to appear in the list without saving a new audit (the list shows saved findings; Findings now on the overview is live).

### H. Expected result

Open counts go down, Resolved counts go up, and the overview's *Content audit worked through* bar fills.

## 4.5 SEO tasks

### A. What is this tab?

A simple task board for SEO work: **To do → In progress → In review → Completed**, with assignees, due dates, priorities and comments.

### B. Why do we need it?

So the team knows who is doing what, by when, and so every piece of work is reviewed.

### C. Where does it fit?

When a finding or improvement needs planned work, create a task. Check your tasks daily.

### D. Interface

![Figure 25. SEO tasks board: one column per status. Each card shows the assignee, due date (red when overdue), priority, page and the linked finding's audit status.](images/seo-manual/tasks-board.png)

- **New task** (needs `seo.publish`).
- Filters: *Open tasks* (default), To do, In progress, In review, Completed, All tasks; and *Everyone*, *Assigned to me* or a team member.
- Click a card to open the task panel (comments, status buttons, linked finding).

Full details and the workflow are in **Chapter 8**.

### E–H.

See Chapter 8 for step-by-step use, the real example, mistakes and results.

## 4.6 Redirect manager

### A. What is this tab?

The list of **server-side redirects**: rules that send anyone (visitors and search engines) who opens an old address to a new one.

### B. Why do we need it?

When a page's address changes or a page is removed, old links and Google's stored address would otherwise lead to an error. A redirect keeps visitors and the page's search reputation.

### C. Where does it fit?

Whenever a slug changes, a page is deleted, or content is merged.

### D. Interface

![Figure 26. Redirect manager. The development copy has no redirects yet.](images/seo-manual/redirects-empty.png)

- **Flatten chains** — points every chained redirect straight at its final destination (loops are left for a person to fix).
- **New redirect** — opens the editor.
- Filters: search paths or notes; type (*All types*, 301, 302, 410); *Active and inactive / Active / Inactive*.
- Table: old path, destination, type, active, **hits** (how many times the redirect was used, and when last), changed date, and **History** and **Delete** actions.
- Without `seo.publish`: *"Only administrators can change redirects."*

![Figure 27. New redirect dialog (example values typed for illustration; this redirect was not saved).](images/seo-manual/redirects-new.png)

| Field | Meaning |
|---|---|
| Old path | The old address on this site, starting with `/`. Each old path can have only one rule. |
| Type | **301 Permanent** — moved for good (passes search signals). **302 Temporary** — temporarily elsewhere. **410 Gone** — removed on purpose, no destination. |
| Destination | A path on this site, or an `https://` address on a host listed in SEO settings → Redirect safety. |
| Note | Why the redirect exists. |
| Active | Untick to switch off without deleting. |

The editor checks the rule while you type and shows warnings. Saving a redirect **from a live page** asks for confirmation ("Redirect a live page?"). Deleting a redirect that has been used asks for confirmation because visitors may land on a missing page.

### E. Step-by-step

1. Click **New redirect**.
2. Enter the old path, choose 301 (usually), enter the destination, add a note.
3. Read any warning, then **Save redirect**. It works immediately.
4. Visit the old address in a browser to confirm you land on the new page.
5. After many changes, click **Flatten chains**.

### F. Real Tavqen example

If the Tavqen PDF product were ever renamed from `/products/tavqen-pdf` to `/products/pdf-tool`, the engine automatically moves the page's SEO record to the new address, but old links would break. A 301 redirect from the old address to the new one keeps them working. Figure 27 shows the dialog filled in with such example values (not saved).

### G. Common mistakes

- Using 302 for a permanent move.
- Chains (A → B → C) and loops (A → B → A) — the audit flags both.
- Redirecting to a page that does not exist.
- Deleting old redirects that still receive hits.

### H. Expected result

Old addresses lead to the right page; the audit shows no redirect chain/loop/missing-target findings.

## 4.7 Sitemap & robots

### A. What is this tab?

A view of the **XML sitemap** (the list of pages we ask search engines to crawl) and the editor for **robots.txt** (the file that tells crawlers which paths they may request).

### B. Why do we need it?

The sitemap helps search engines find our pages. robots.txt keeps them out of private areas. Mistakes here can hide the whole site from Google.

### C. Where does it fit?

Check the sitemap after publishing or unpublishing content. Touch robots.txt rarely, and only with care.

### D. Interface — XML sitemap

![Figure 28. XML sitemap: 14 included URLs with their last-modified dates, and 2 excluded URLs with the reason (the two legal pages are drafts).](images/seo-manual/sitemap-xml.png)

- **Open sitemap.xml** — the real file.
- Sitemap URL, when it was checked, number of included and excluded URLs.
- **Included** list with *lastmod* (the content's real last-updated date).
- **Excluded — and why**: e.g. *Draft - not public*, *Marked noindex*, *Redirected to …*, *Product pages are excluded in sitemap settings*, *Site-wide indexing is disabled*.
- Notes: generated on every request (no regeneration needed); priority and changefreq are omitted because Google ignores them; a single file is used; which content types are included is set in SEO settings.

### D. Interface — robots.txt

![Figure 29. robots.txt: the rules editor (currently the safe default), validation result, preview of what will be served, and change history.](images/seo-manual/sitemap-robots.png)

- **Open robots.txt** — the real file.
- **Rules** — editable text (needs `seo.manage_settings`). The safe default blocks `/admin/`, `/api/`, `/django-admin/`, `/client/` and `/proposal/`.
- Validation message, e.g. *"Valid. No public pages are blocked."* Errors (wrong format, Sitemap not a full URL, rule before a User-agent line) prevent saving; warnings explain ignored fields.
- **Preview of what will be served** — the sitemap line is added automatically.
- **Change note (optional)** and **Save & publish**. **Load safe default** fills the editor with the default.
- **Change history** — every saved version, with **Load into editor** and **Restore**, and **Restore the safe default**.
- If rules would block the entire site, a confirmation dialog appears: *"Block the entire site from search engines?"*

> **Warning:** robots.txt controls **crawling**, not indexing. A blocked page can still appear in Google if other sites link to it. To remove a page from Google, use *noindex* in Page optimization — and **do not** block it in robots.txt, or Google can never see the noindex.

### E. Step-by-step (robots.txt)

1. Only edit when you know exactly which path to block and why.
2. Type the rule; read the validation message and the preview.
3. Write a change note; click **Save & publish**.
4. Open robots.txt to confirm. If something went wrong, use **Restore** on the previous version.

### F. Real Tavqen example

Figure 28: the two legal pages (*Terms of Use*, *Privacy Policy*) are drafts, so they are correctly excluded. When they are published in Website content, they appear in the sitemap automatically.

### G. Common mistakes

- `Disallow: /` (blocks everything).
- Blocking a page to "remove it from Google".
- Expecting to "regenerate" the sitemap — it is always current.

### H. Expected result

The sitemap lists exactly the pages you want found; robots.txt shows "Valid. No public pages are blocked."

## 4.8 Structured data

### A. What is this tab?

A read-only inspector of the **JSON-LD structured data** the site outputs for each published page.

### B. Why do we need it?

Structured data describes a page to search engines in a machine-readable way (for example "this is a software application", "this is the organization"). It can make pages eligible for richer search results.

### C. Where does it fit?

Check it after publishing products or projects, or when the audit shows a "Structured data note".

### D. Interface

![Figure 30. Structured data: the rules, the Organization block for the home page, and the list of pages with their schema types.](images/seo-manual/structured-data.png)

- **Rules** — generated from CMS records only; ratings, reviews, prices, availability and addresses are never invented; a custom block replaces a generated block of the same type; JSON-LD is escaped so it cannot inject scripts. Validate the live output with Google's Rich Results Test or the Schema.org validator after publishing.
- **Organization (home page)** — the Organization JSON-LD; edit its values in **SEO settings**.
- Filter: *All published pages, With notes, With custom schema, Pages, Products, Projects, Job openings, Legal pages*.
- Each page shows its schema types (e.g. Home: *Organization, WebSite*; What We Build: *WebPage*; Products: *CollectionPage*). Expand a page to read the blocks, warnings and conflicts.

To add or change a custom block, open the page in **Page optimization → Structured data**.

### E–H.

1. Open the tab, choose *With notes*, read each note.
2. If a note is about missing information, add the real information in the content (not in custom JSON-LD).
3. **Mistake:** adding ratings or prices that are not shown on the page — this breaks Google's guidelines.
4. **Result:** every published page has accurate, generated structured data.

## 4.9 Image SEO

### A. What is this tab?

Every image in the media library with its alt text, file size, format, where it is used, and flags for problems.

### B. Why do we need it?

**Alt text** describes an image for people who cannot see it (screen readers) and gives search engines context. Large files slow pages down.

### C. Where does it fit?

Whenever the audit shows "Image without alt text", and after uploading new images.

### D. Interface

![Figure 31. Image SEO with the four real images of the development copy — all flagged "Missing alt text", three also "Unclear file name". "Used on" shows where each image appears.](images/seo-manual/image-seo.png)

- Search file names or alt text; filter **Needs attention** (default), **All images**, **Used on public pages**.
- Each image: thumbnail, file name, flags, format, dimensions, size, an **alt text** field, a **Decorative** checkbox, **Save**, and **Used on** (pages and fields).

| Flag | Meaning |
|---|---|
| Missing alt text | No alt text and not marked decorative. |
| Generic alt text | Alt text is a meaningless word (image, photo, picture, img, logo, screenshot, banner, cover, icon, untitled, placeholder, graphic) or the same as the file name. |
| Alt text repeated | The same alt text is used on three or more images. |
| Large file | Bigger than 400 KB. |
| Unclear file name | Names like *IMG_1234*, *Screenshot…*, *WhatsApp Image…*, long hex strings, or only numbers. |
| Not used | The image is not used anywhere. |

Editing here updates the media item (alt text and decorative flag); files and their relationships are never changed. Saving needs `seo.edit`.

### E. Step-by-step

1. Keep the filter on **Needs attention**.
2. For each image, look at the thumbnail and **Used on**.
3. Write alt text that describes what the image shows and why it matters on that page (about one sentence).
4. If the image is purely decorative (a background pattern), tick **Decorative** instead — it then gets an empty alt attribute on purpose.
5. Click **Save**.

### F. Real Tavqen example

*Screenshot 2026-10-27 183922.png* is used on Tavqen PDF (as logo, cover and screenshot), on the home page and on the About page. It has no alt text, which causes the "Image without alt text" warning on the home page and on Tavqen PDF. Writing accurate alt text for it fixes both at once (the two project pages are flagged for their own images).

### G. Common mistakes

- Writing "image" or the file name as alt text (flagged as generic).
- Stuffing keywords into alt text.
- Marking informative images (product screenshots) as decorative.

### H. Expected result

The *Image SEO* progress bar on the overview increases; "Image without alt text" findings disappear on the next saved audit.

## 4.10 Internal linking

### A. What is this tab?

A site-wide view of how published pages link to each other, with link suggestions.

### B. Why do we need it?

Internal links help visitors move around and help search engines discover pages and understand which pages are important. A page with no incoming links is hard to find.

### C. Where does it fit?

Monthly, and whenever a new product, project or job is published.

### D. Interface

![Figure 32. Internal linking: summary counts, the page table with incoming/outgoing links, notes and suggestions, and how the numbers are worked out.](images/seo-manual/internal-linking.png)

- Summary: **Published pages**, **No incoming links** (excluding the home page), **One incoming link at most**, **Many outgoing links** (more than 40), **Broken internal links** (links to the content audit).
- Search and filter: All pages, No incoming links, One incoming link at most, Many outgoing links, With broken links, With link suggestions.
- Table: **Page**, **Incoming** (with the number of linking pages and site-wide navigation links), **Outgoing**, **Notes** (badges), **Suggested links to review** with the reason (e.g. *Same project category*, *Next step for interested visitors*).
- **How this is worked out** — the rules.

In each page editor, **Internal linking** shows the same information for one page:

![Figure 33. Page editor → Internal linking for Tavqen PDF: links pointing here (Home featured products section, Products listing), links from this page, and linking opportunities.](images/seo-manual/editor-internal-linking.png)

> **Limitation:** Links are read from **structured CMS fields only** — navigation, hero and section buttons, listings and related records. Page body text on this site is plain text without links, and **links built into page templates are not counted** (for example breadcrumbs and the standard "Contact us about…" and "All products" buttons on product pages). That is why the editor says "No internal links found in this page's CMS fields" for Tavqen PDF even though the public page shows breadcrumb and contact links.

### E. Step-by-step

1. Filter **No incoming links** — every listed page needs at least one link (from navigation, a section button or a related record).
2. Filter **With link suggestions** — review each suggestion; add the link in the content editor where it genuinely helps the reader, using descriptive link text.
3. Nothing is inserted automatically.

### F. Real Tavqen example

In the copy, the *vpn* project page receives 2 links and the engine suggests linking it to the *pdf* project (same project category) and to Contact. Adding a "related project" link between the two project pages strengthens both.

### G. Common mistakes

- Adding many links with vague text such as "click here".
- Assuming a page is an orphan in real life when it is linked from a template — check the public page.

### H. Expected result

No pages without incoming links; important pages receive several contextual links.

## 4.11 Search performance

### A. What is this tab?

The place to import **Google Search Console** performance exports (CSV) and analyse clicks, impressions, CTR and average position.

### B. Why do we need it?

It is the only place in the engine with **real Google data** — how often our pages appear in search and get clicked.

### C. Where does it fit?

Monthly (or weekly): export from Search Console, import, review opportunities.

### D. Interface

![Figure 34. Search performance in the development copy: Google Search Console is "Not connected", the import form, and "No search performance data yet" because no file has been imported.](images/seo-manual/search-performance.png)

- Source line: *Search Console import*, label and last import date.
- **Google Search Console** panel — status **Not connected**, the setup steps, and the note that a direct connection is not built yet.
- **Import a Search Console export** (needs `seo.publish`): **Report** (*Queries.csv*, *Pages.csv*, *Dates.csv*), **From**/**To** dates, **CSV file**, **Import**.
- With data: **Trend** (clicks, impressions, CTR, impression-weighted average position, a chart, and a date filter), **Top queries**, **Top pages**, **change between periods** for pages and queries (gaining and losing visibility), **CTR opportunities**, and **Imported reports** (with Delete).

Full guidance is in **Chapter 9**.

### F–H.

The development copy contains **no** Search Console data, so this manual cannot show real Tavqen search numbers. Chapter 9 uses a clearly labelled illustrative example.

## 4.12 SEO reports

### A. What is this tab?

A report for a chosen period: audit activity, team work, resolved issues, site condition now, and overlapping Search Console imports.

### B/C.

For monthly reviews and for sharing progress with the team. Full guidance in **Chapter 11**.

### D. Interface

![Figure 35. SEO reports for 27 Oct – 25 Nov 2026 in the development copy: 2 saved audits, 45 issues first detected, 0 resolved, 45 outstanding; site condition 50/100; 1 task completed; no Search Console report in the period.](images/seo-manual/reports.png)

- **Download CSV**, **Print / save as PDF**.
- **From**/**To** dates and presets **Last 7 days**, **Last 30 days**, **Last 90 days**.
- Sections: *Audit activity in the period*, *Site condition now*, *Team work in the period*, *Issues resolved in the period*, *Search performance*, and notes. Each section shows its source tag.

## 4.13 SEO settings

### A. What is this tab?

Site-wide SEO defaults and configuration.

### B. Why do we need it?

These values are used whenever a page has no value of its own, and they control site-wide behaviour (indexing, sitemap content, organization data, verification).

### C. Where does it fit?

Set up once; change rarely and carefully. Needs `seo.manage_settings` (the screen message says "Only a super administrator can change SEO settings" to people without it).

### D. Interface

![Figure 36. SEO settings — top of the page.](images/seo-manual/settings-top.png)

![Figure 37. Website identity & defaults and Default robots settings, including the "Discourage search engines from indexing this site" switch.](images/seo-manual/settings-identity-robots.png)

**Website identity & defaults**

| Field | Meaning |
|---|---|
| Canonical domain | The official address used for canonical URLs, the sitemap and social tags (e.g. `https://tavqen.com`). Empty = the server's SITE_URL. |
| Website name | Used in titles and social tags ("Tavqen Technology"). |
| Title template | `{title} | {site_name}` — applied when a title does not already contain the site name. |
| Default SEO title (home page) | The home page's search title. |
| Default meta description | Used only when a page has no description of its own — the audit flags pages that rely on it. |
| Default social sharing image | 1200 × 630 px recommended. |

**Default robots settings** — Max snippet, Max image preview (*Search engine decides*, *None*, *Standard*, *Large (recommended)*), Max video preview, and **Discourage search engines from indexing this site**.

> **Warning:** "Discourage search engines from indexing this site" adds noindex to **every page**. It is only for staging copies — never for the production site. Turning it on asks for confirmation ("Remove the whole site from search?"), and the audit raises a Critical finding while it is on.

![Figure 38. Organization structured data and Sitemap content types.](images/seo-manual/settings-organization-sitemap.png)

**Organization structured data** — Organization name, Legal name (only if registered), Description, Logo, *Publish the site contact email as a ContactPoint*, Social profiles (sameAs — edited in Site settings), and **Preview**. Leave fields empty rather than guessing.

**Sitemap** — Include product pages / project pages / job openings / legal pages. Static pages are always included when published. Excluding a type does not noindex it.

![Figure 39. Verification & analytics and Redirect safety.](images/seo-manual/settings-verification-redirects.png)

**Verification & analytics** — Google Search Console token (the `content` value of the google-site-verification tag), Bing Webmaster token, Google Analytics 4 measurement ID (adds the GA4 tag to public pages — check cookie consent first), X (Twitter) handle. Only token values are stored — never passwords or API keys.

**Redirect safety** — Allowed redirect hosts, one per line (e.g. `docs.tavqen.com`). Redirects to any other external site are refused.

### E. Step-by-step

1. Change only what you need; click **Save settings**.
2. Check a public page (title, social preview) and the sitemap afterwards.

### F. Real Tavqen example

The copy uses the default title template `{title} | {site_name}` with website name *Tavqen Technology*, so the What We Build page's title becomes *What We Build | Tavqen Technology*. The canonical domain is empty, so the development address is used; on production it must be the real domain. The social profile currently stored in Site settings is `https://linkedin.com/tavqen_testing`, which looks like a test value and should be checked before launch.

### G. Common mistakes

- Turning on "Discourage indexing" on production.
- Leaving the canonical domain empty on production when the server's SITE_URL is not the public domain.
- Entering unverified organization information.

### H. Expected result

Correct defaults on every page, a correct Organization block on the home page, and a sitemap with the right content types.


# Chapter 5 — Complete Page SEO Optimization Guide

This chapter is the practical workflow for optimizing **any** Tavqen page from start to finish. Each step names the screen to use.

## Step 1 — Select a page

- **Screen:** SEO → Page optimization.
- Use the **Quick filter** to find work: *Incomplete SEO*, *With open issues*, *No focus query*, or *Assigned to me*. Or start from a finding in Content audit, a task, or a chip in **Needs attention** on the overview.
- Click the page name to open the editor.

## Step 2 — Inspect the current SEO status

- **Screen:** the page editor, workflow bar.
- Read **SEO status** (Defaults / Draft / Needs review / Approved / Published) and **Content** (Published/Draft).
- "Using content defaults — nothing saved yet" means no SEO record exists: every value is a fallback.
- "Changes not live yet" means someone saved a draft that is not published. Do not overwrite another person's draft without talking to them — check **Revision history**.

## Step 3 — Understand its audit findings

- **Screen:** editor → **Audit findings** (from the last saved audit), or Content audit filtered by the page.
- Each finding has *why it matters* and *how to fix* (Chapter 7).

## Step 4 — Choose the most important issues first

Work in this order:

1. **Critical** (can break indexing — for example noindex on a published page).
2. **Warning** (duplicate descriptions, missing alt text, broken links, redirect chains).
3. **Improvement** (dedicated SEO title, length, social image, slug, orphan page).
4. **Informational** (focus query, structured-data notes, intentional canonicals).

Only critical and warning findings affect the Site hygiene score.

## Step 5 — Optimize the page title

- **Screen:** editor → **Search appearance** → *SEO title*.
- Describe what the page offers, most important words first. Do not add "| Tavqen Technology" — the title template adds it.
- Aim for the **30–60 character** guide (counted on the full title). The audit flags titles shorter than 15 or longer than 65 characters.
- Every page must have a **different** title.
- A title typed in the content editor's own *SEO title* field (Website content, Products, Projects, Careers, Legal pages) also counts as a dedicated SEO title. A value published in Page optimization takes priority over it.
- Check the **Search result preview**.

## Step 6 — Write a meta description

- **Screen:** editor → **Search appearance** → *Meta description*.
- One or two sentences telling the searcher what they will find and why it is useful. Aim for **70–160 characters** (the audit flags under 50 or over 170).
- Must be unique — never rely on the site default description.
- Google may rewrite descriptions; a good one still helps people choose our result.

## Step 7 — Choose the primary search topic

- **Screen:** editor → **Keywords & guidance** → *Focus query* (and *Secondary queries or topics*).
- Pick the main search the page should answer, in the words a real person would type (for example *desktop pdf editor* rather than *PDF solution suite*).
- When you type it, the **Editorial check** shows whether the SEO title, meta description and H1 mention it. This is a writing aid only — do not repeat words unnaturally.
- Focus queries are **planning fields**: they are never published as a keyword tag.

## Step 8 — Improve headings and content

- **Outside the SEO workspace:** use **Edit content** (top of the editor) to open the content editor (Website content, Products, Projects, Careers or Legal pages).
- The **H1** (main heading) comes from the page's **hero title** for static pages, or the product/project/job name. The audit flags an empty H1.
- Use H2/H3 headings to structure the content clearly. The engine does not analyse body text beyond empty legal headings, so content quality is a human judgement.

> **Outside the engine:** The SEO Engine does not edit page text or headings. Content is edited in the content editors; changes there are published with the content's own **Publish** action.

## Step 9 — Optimize images and alt text

- **Screen:** SEO → **Image SEO** (or the media library).
- Write alt text that describes the image's content and purpose. Mark purely decorative images as **Decorative**.
- Avoid generic alt text ("image", "screenshot", the file name).
- Large files (over 400 KB) and unclear file names are flagged. Renaming or re-compressing files is done by uploading a better image in the content editor.

## Step 10 — Improve internal links

- **Screen:** editor → **Internal linking**, and SEO → **Internal linking**.
- Check *Links pointing here*: every page needs at least one. Review *Linking opportunities* and add links in the content editor or Navigation, using descriptive link text.
- Remember template links (breadcrumbs, standard buttons) are not counted.

## Step 11 — Check canonical URLs and indexing settings

- **Screen:** editor → **Indexing** and **Canonical & URL**.
- For a normal public page: *index* ticked, *follow* ticked, custom canonical **empty**. The **Live robots tag now** should read `index, follow, max-image-preview:large`, and the **Live canonical now** should be the page's own address.
- Change these only with a clear reason and publishing permission. The system asks for confirmation for high-impact changes.

## Step 12 — Check structured data (where relevant)

- **Screen:** editor → **Structured data**, or SEO → Structured data.
- Read the generated blocks and any notes. Fix missing facts in the content. Use custom JSON-LD only for true, visible information, and use **Validate & preview** first.

## Step 13 — Save, submit and publish

- **Save draft** while working.
- **Submit for review** when finished. The status becomes *Needs review*.

## Step 14 — How approval works

- A reviewer (someone with `seo.publish`) opens the page and reads the changes and previews.
- **Request changes** sends it back to *Draft*. **Approve** marks it approved. **Save & publish** makes it live (and records the reviewer as approver if needed).
- High-impact changes show a confirmation dialog.
- The system does not prevent a person from approving their own submission — follow the team rule in Chapter 8.

## Step 15 — Re-run the audit

- **Screen:** SEO overview → **Run & save audit**, or Content audit → **Run audit now** (needs `seo.publish`).
- Findings that are fixed are resolved automatically. Findings that came back are reopened.

## Step 16 — Resolve findings

- **Screen:** Content audit → finding → status **Resolved**.
- The server re-runs the checks. If the problem still exists, it refuses: *"The audit still detects this issue. Fix it on the page (and publish the SEO changes), then mark it resolved."*

> **Remember:** Completing an SEO task and resolving an audit finding are **different actions**. A task records that work was done and reviewed. A finding is only resolved when the underlying problem is actually gone and the checks confirm it.

## Step 17 — Confirm the change on the public website

- Click **View page** in the editor.
- Check the browser tab title. To see the description and canonical, right-click → *View page source* and search for `<title>`, `name="description"` and `rel="canonical"`.
- For social previews, use the platform's own preview tools (they cache old versions).
- Google updates its results only after it re-crawls the page — this can take days or weeks. You can ask Google to re-crawl in Search Console (*URL inspection → Request indexing*), outside our system.

# Chapter 6 — Three Real Tavqen Page Optimization Examples

The three pages below were inspected on 25 November 2026 in the local development website (isolated copy of the development database). Titles, descriptions, headings, images, links, structured data and audit findings are copied from the rendered pages and the engine. **The suggestions are recommendations only; nothing on the live website was changed.**

## 6.1 Example 1 — Home page

### 1. Page introduction

| Item | Value |
|---|---|
| Page name | Home |
| URL | `/` |
| Purpose | Introduce Tavqen as a software studio and product company, and route visitors to services, products, projects, careers and contact. |
| Audience | Prospective clients, product users, job seekers. |

![Figure 40. The real Tavqen home page (local development site).](images/seo-manual/public-home.png)

### 2. Existing SEO analysis

| Item | Current value (verified) |
|---|---|
| Title | *Tavqen Technology — Software studio & product company* |
| Meta description | *Tavqen Technology designs and develops web, mobile and custom software for clients, and builds its own digital products.* |
| Robots | `index, follow, max-image-preview:large` |
| Canonical | the page's own address |
| H1 | *We Build Technology That Moves You Forward.* |
| Main H2s | Where would you like to start? · A full range of digital capability. · Two disciplines. One standard of craft. · Tools we design and maintain. · Selected work. · A clear, collaborative process. · Modern, proven foundations. · Have an idea worth building? |
| Images in the main content | 3, all rendered with empty alt text |
| Internal links | 21 distinct links in the main content (contact, products, what we build with one anchor per service, projects, careers, the Tavqen PDF product, the two projects). The engine counts 8 outgoing CMS-managed links. |
| Structured data | Organization, WebSite |
| Audit findings | **Warning** — Image without alt text ("Screenshot 2026-10-27 183922"). **Informational** — No target query planned. |
| SEO record | None (status *Defaults*). The title comes from the home page's own SEO title field. |

![Figure 41. Page editor for the home page — Search appearance.](images/seo-manual/editor-home.png)

### 3. Improvement plan

1. **Alt text** — fix the warning by adding alt text to the image in Image SEO (the same image also causes the alt-text warning on the Tavqen PDF page, so one fix helps both). If the image is a placeholder rather than real Tavqen work, replace it in the content editor with a real screenshot.
2. **Focus query** — record what the home page should be found for (planning).
3. The title and description are already specific and within the guides; keep them.

### 4. Before and after

| Element | Before | Suggested |
|---|---|---|
| Focus query | *(none)* | *software development company* (secondary: *custom software development, mobile app development, digital products*) |
| Image alt text — "Screenshot 2026-10-27 183922" | *(empty)* | Describe what the image really shows, e.g. "Tavqen PDF main window showing an open document" — **only if that is what it shows**. If it is a placeholder, replace the image. |
| Title | *Tavqen Technology — Software studio & product company* | No change needed (about 53 characters, unique). |

### 5. How to implement

1. SEO → **Image SEO** → find *Screenshot 2026-10-27 183922.png* → write the alt text → **Save**.
2. SEO → **Page optimization** → **Home** → **Keywords & guidance** → *Focus query* → **Submit for review**; a reviewer clicks **Save & publish**.

### 6. How to verify

1. Content audit → filter the page → set the alt-text finding to **Resolved**; the system accepts it once the alt text is saved.
2. Open the home page → *View page source* → check the `alt="…"` attributes of the images.

## 6.2 Example 2 — What We Build (services page)

### 1. Page introduction

| Item | Value |
|---|---|
| Page name | What We Build |
| URL | `/what-we-build` |
| Purpose | Present Tavqen's services (web, mobile, custom software, games, UI/UX, backend & APIs, cloud, digital products) and how projects work. |
| Audience | Prospective clients comparing development partners. |

![Figure 42. The real What We Build page.](images/seo-manual/public-what-we-build.png)

### 2. Existing SEO analysis

| Item | Current value (verified) |
|---|---|
| Title | *What We Build \| Tavqen Technology* |
| Meta description | *Web development, mobile apps, custom software, game development, UI/UX design, backend and API development, cloud deployment and digital product development.* |
| Robots / canonical | `index, follow, max-image-preview:large` / own address |
| H1 | *Everything an idea needs to become software.* |
| H2s | Connected capabilities. · Our toolkit. · How a project moves. · Related work. · Not sure which service you need? |
| Images in main content | none |
| Internal links (main content) | Discuss your project → `/contact` · Talk to us about Web Development → `/contact?topic=project&type=web` · Talk to us → `/contact` |
| Incoming links (engine) | 3 |
| Structured data | WebPage |
| Audit findings | **Improvement** — No dedicated SEO title ("Search title falls back to 'What We Build'"). **Informational** — No target query planned. |
| Note | The "Related work" section shows *"Related projects will appear here."* — no project is linked to a service yet. |

![Figure 43. Page editor for What We Build — Search appearance.](images/seo-manual/editor-what-we-build.png)

### 3. Improvement plan

1. Give the page a **dedicated SEO title** that says what a searcher gets ("What We Build" does not mention software or development).
2. Make the description read like a sentence for a person, not a list.
3. Record a focus query.
4. Link real projects to their services (in Projects → each project's services) so *Related work* shows examples and internal links increase.

### 4. Before and after

| Element | Before | Suggested |
|---|---|---|
| SEO title | *(none — falls back to "What We Build")* → full title *What We Build \| Tavqen Technology* | *Web, Mobile & Software Development* → full title *Web, Mobile & Software Development \| Tavqen Technology* (about 54 characters) |
| Meta description | *Web development, mobile apps, custom software, game development, UI/UX design, backend and API development, cloud deployment and digital product development.* | *Tavqen Technology designs and builds web apps, mobile apps and custom software — from UI/UX and APIs to cloud deployment. See how we work.* (about 140 characters) |
| Focus query | *(none)* | *software development services* |
| Related work | *Related projects will appear here.* | Link the *vpn* and *pdf* projects to the services they used (content change). |

### 5. How to implement

1. Page optimization → **What We Build** → **Search appearance**: type the SEO title and description; watch the length guides and preview.
2. **Keywords & guidance** → Focus query → check the Editorial check.
3. **Submit for review** → reviewer **Save & publish**.
4. Projects (Portfolio) → edit each project → select its services → publish (content change).

### 6. How to verify

1. Content audit → *No dedicated SEO title* on `/what-we-build` → **Resolved** (accepted once published).
2. View page → browser tab shows the new title; page source shows the new description.
3. Internal linking → What We Build → outgoing links increase after projects are linked.

## 6.3 Example 3 — Tavqen PDF (product page)

### 1. Page introduction

| Item | Value |
|---|---|
| Page name | Tavqen PDF |
| URL | `/products/tavqen-pdf` |
| Purpose | Present the Tavqen PDF product, its screenshots and updates. |
| Audience | People looking for a PDF tool. |

![Figure 44. The real Tavqen PDF product page.](images/seo-manual/public-tavqen-pdf.png)

### 2. Existing SEO analysis

| Item | Current value (verified) |
|---|---|
| Title | *Tavqen PDF \| Tavqen Technology* |
| Meta description | *Tavqen Technology is a software development studio and independent product company building web, mobile and custom software.* — this is the **site default description**, shared with other pages; it does not describe the product. |
| Robots / canonical | `index, follow, max-image-preview:large` / own address |
| H1 | *Tavqen PDF* |
| H2s | Screenshots · Product updates |
| Images | 3 in the main content — all the **same image** (*Screenshot 2026-10-27 183922*), used as logo, cover and screenshot, with empty alt text |
| Social image | the product's cover image (that same image) |
| Internal links (rendered) | Home → `/`, Products → `/products` (breadcrumbs), Contact us about Tavqen PDF → `/contact…`, All products → `/products`. The engine reports **0** outgoing CMS-managed links (these are template links) and **2** incoming (Home featured products, Products listing). |
| Structured data | SoftwareApplication, BreadcrumbList |
| Audit findings | **Warning** — Duplicate meta description ("uses the site default description"). **Warning** — Image without alt text. **Improvement** — No dedicated SEO title. **Informational** — No target query planned. |

### 3. Improvement plan

1. **Write a product-specific description** (fixes the warning). The engine takes a product's description from, in order: the published SEO description (Page optimization), the product's own *SEO description* field, its **summary**, then its **tagline**. Best practice: fill the product's **summary** in the Products editor (it is also shown on the site), or write a meta description in Page optimization.
2. **Alt text** for the image — and replace the placeholder with real product screenshots (a logo, a cover and screenshots should normally be different images).
3. **Dedicated SEO title** that says what the product is.
4. **Focus query** for planning.

### 4. Before and after

> The product's real features are not described in the CMS, so the suggestions below use placeholders in square brackets. Replace them with what Tavqen PDF actually does.

| Element | Before | Suggested |
|---|---|---|
| SEO title | *(none)* → *Tavqen PDF \| Tavqen Technology* | *Tavqen PDF — [main benefit, e.g. Desktop PDF Tool]* → e.g. *Tavqen PDF — Desktop PDF Tool \| Tavqen Technology* (about 50 characters) |
| Meta description | site default (*Tavqen Technology is a software development studio…*) | *Tavqen PDF lets you [view, merge and convert] PDF files on [platform]. A [fast, lightweight] tool made by Tavqen Technology.* (keep 70–160 characters) |
| Image alt text | *(empty)* | After replacing the placeholder: *"Tavqen PDF window with [what the screenshot shows]"* for each screenshot; the logo can use *"Tavqen PDF logo"*. |
| Focus query | *(none)* | *[pdf tool type] for [platform]*, e.g. *pdf editor for windows* (the placeholder text the editor itself suggests) — only if accurate |

The bulk import preview in Figure 22 shows how such a description would appear as a change before it is applied.

### 5. How to implement

1. Products → **Tavqen PDF** → fill the **summary**; upload real screenshots and a logo; publish the product (content change).
2. SEO → **Image SEO** → write alt text for the new images → **Save**.
3. Page optimization → **Tavqen PDF** → **Search appearance** (SEO title; meta description if you did not fill the summary) → **Keywords & guidance** → **Submit for review** → reviewer **Save & publish**.
4. Optional: create a task from the finding (Content audit → **Create task**) so the work is tracked and reviewed (Chapter 8 shows a real task created from the same kind of finding).

### 6. How to verify

1. Content audit → *Duplicate meta description* → **Resolved** (refused until the description is really unique — see Figure 24).
2. Image SEO → the image is no longer in *Needs attention*.
3. View page → the browser tab title and page-source description match.
4. Save a new audit: the overview's *Pages optimized* count rises when the page has both a published SEO title and description.

## 6.4 A quick fourth example — the *vpn* project page

![Figure 45. The real vpn project page.](images/seo-manual/public-project-vpn.png)

The project page `/projects/vpn` has the title *vpn | Tavqen Technology* and the description *vpn* (3 characters). The engine reports: *No dedicated SEO title*, *Very short meta description* ("Description is 3 characters"), three *Image without alt text* warnings, and *No target query planned*. The engine counts 2 incoming CMS-managed links to it, and suggests linking it to the *pdf* project (same category) and to Contact. Fixing it means writing a real project title and summary in Projects, alt text for its three gallery images, and an SEO title in Page optimization.

# Chapter 7 — Understanding SEO Audit Findings

## 7.1 How the audit works

1. The audit reads the **current CMS data** for every published page: the effective title, description, canonical, robots directives, H1, images, slug, links (from structured CMS fields), redirects, structured data and settings.
2. It runs **27 checks** and produces **findings**. Each finding has a severity, a category, a message, the page, and a link to where it is fixed.
3. **Live vs saved:** the overview's *Findings now* and *Needs attention* run the checks live every time you open them. **Run & save audit** stores the findings as **tracked issues** (Content audit).
4. When an audit is saved: new problems become **Open**; problems no longer detected become **Resolved** automatically ("No longer detected by a saved audit"); resolved problems that come back are **reopened**; **Ignored** findings stay ignored.
5. The audit does **not** fetch pages over the network, test external links, measure speed or know what Google has indexed.

## 7.2 Severity and category

| Severity | Meaning | Affects hygiene score? |
|---|---|---|
| Critical | Breaks indexing or is clearly wrong. Fix first. | Yes |
| Warning | Likely hurts visibility or usability. | Yes |
| Improvement | Editorial or technical polish. | No |
| Informational | Worth knowing; may be intentional. | No |

| Category | Meaning |
|---|---|
| validation | A configuration error the CMS can detect with certainty. |
| technical | Crawling/indexing behaviour of the generated site. |
| editorial | Writing guidance — judgement calls, not ranking rules. |



## 7.3 All 27 checks

The table below is generated from the engine's own check list (`apps/seo/audit.py`). Thresholds: title shorter than 15 or longer than 65 characters; description shorter than 50 or longer than 170 characters. Every fix is verified the same way: **Publish the change, then mark the finding Resolved (the system re-checks) or save a new audit.**


### Summary table

| # | Check | Severity | Category | Usually fixed by |
|---|---|---|---|---|
| 1 | Published page is marked noindex | Critical | technical | SEO (publish permission) |
| 2 | Indexing is disabled for the whole site | Critical | technical | SEO lead / admin |
| 3 | Invalid canonical URL | Critical | validation | SEO (publish permission) |
| 4 | Canonical points to a page that is not available | Critical | technical | SEO (publish permission) |
| 5 | Published page has no meta description | Critical | validation | SEO editor |
| 6 | Duplicate search title | Warning | technical | SEO editor |
| 7 | Duplicate meta description | Warning | technical | SEO editor |
| 8 | Image without alt text | Warning | validation | SEO editor |
| 9 | Broken internal link | Warning | technical | SEO / content editor |
| 10 | Internal link points to a redirect | Improvement | technical | SEO / content editor |
| 11 | Redirect loop | Critical | validation | SEO (publish permission) |
| 12 | Redirect chain | Warning | technical | SEO (publish permission) |
| 13 | Redirect to a missing page | Warning | technical | SEO (publish permission) |
| 14 | No page-specific social image | Improvement | editorial | SEO / content editor |
| 15 | Page has no main heading (H1) | Warning | validation | Content editor |
| 16 | Empty heading in page text | Improvement | validation | Content editor |
| 17 | No dedicated SEO title | Improvement | editorial | SEO editor |
| 18 | Very short title | Improvement | editorial | SEO editor |
| 19 | Long title may be shortened in results | Improvement | editorial | SEO editor |
| 20 | Very short meta description | Improvement | editorial | SEO editor |
| 21 | Long meta description may be shortened | Improvement | editorial | SEO editor |
| 22 | No internal links point to this page | Improvement | technical | SEO / content editor |
| 23 | Unclear URL slug | Improvement | editorial | Content editor + SEO (redirect) |
| 24 | Closed job is still published | Warning | technical | Content / HR |
| 25 | Structured data note | Informational | technical | SEO; developer if the generated data itself is wrong |
| 26 | Canonical points to another page | Informational | technical | SEO (publish permission) |
| 27 | No target query planned | Informational | editorial | SEO editor |

### Details for each check

#### 1. Published page is marked noindex

- **Code:** `noindex_published` · **Severity:** Critical · **Category:** technical
- **What it evaluates:** A published page whose published SEO has noindex.
- **Why it matters:** Search engines will drop this page from their results even though it is public.
- **How to fix:** If this is not intentional, turn indexing back on in Page optimization → Indexing.
- **Where:** Page optimization → Indexing
- **Who:** SEO (publish permission)

#### 2. Indexing is disabled for the whole site

- **Code:** `site_noindex` · **Severity:** Critical · **Category:** technical
- **What it evaluates:** “Discourage indexing” is switched on in SEO settings.
- **Why it matters:** Every page carries noindex. This is only appropriate for a staging copy.
- **How to fix:** Turn off “Discourage indexing” in SEO settings.
- **Where:** SEO settings → Default robots settings
- **Who:** SEO lead / admin

#### 3. Invalid canonical URL

- **Code:** `canonical_invalid` · **Severity:** Critical · **Category:** validation
- **What it evaluates:** A custom canonical that is not a valid absolute URL.
- **Why it matters:** A malformed canonical is ignored or can point search engines at the wrong address.
- **How to fix:** Use a full https:// address, or clear the field to use the page’s own URL automatically.
- **Where:** Page optimization → Canonical & URL
- **Who:** SEO (publish permission)

#### 4. Canonical points to a page that is not available

- **Code:** `canonical_target_missing` · **Severity:** Critical · **Category:** technical
- **What it evaluates:** A custom canonical on our domain pointing to a page that is not published.
- **Why it matters:** The canonical target is not a published, indexable page on this site, so the signal is wasted or harmful.
- **How to fix:** Point the canonical at a live page or clear it.
- **Where:** Page optimization → Canonical & URL
- **Who:** SEO (publish permission)

#### 5. Published page has no meta description

- **Code:** `missing_description` · **Severity:** Critical · **Category:** validation
- **What it evaluates:** A published page with no description at all (none of its own and no site default).
- **Why it matters:** Without any description the site falls back to nothing, and search engines pick arbitrary text.
- **How to fix:** Write a meta description in Page optimization, or fill the content’s summary.
- **Where:** Page optimization → Search appearance, or the content's summary
- **Who:** SEO editor

#### 6. Duplicate search title

- **Code:** `duplicate_title` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** Two or more indexable pages with the same final title.
- **Why it matters:** Several pages share the same title, which makes it hard for people (and search engines) to tell them apart.
- **How to fix:** Give each page a title that describes what is unique about it.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 7. Duplicate meta description

- **Code:** `duplicate_description` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** Two or more indexable pages with the same description, or a page using the site default description.
- **Why it matters:** Repeated descriptions are usually the site default leaking onto pages without their own.
- **How to fix:** Write a description specific to this page.
- **Where:** Page optimization → Search appearance, or the content's summary
- **Who:** SEO editor

#### 8. Image without alt text

- **Code:** `missing_alt` · **Severity:** Warning · **Category:** validation
- **What it evaluates:** An image used on the page that has no alt text and is not marked decorative.
- **Why it matters:** Screen-reader users get no description and image search has no context.
- **How to fix:** Add alt text in Image SEO, or mark the image decorative if it carries no information.
- **Where:** Image SEO
- **Who:** SEO editor

#### 9. Broken internal link

- **Code:** `broken_internal_link` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** A CMS-managed link (navigation, button, listing) pointing to an address with no published page.
- **Why it matters:** A button or menu link points to an address with no published page.
- **How to fix:** Update the link, publish the target page, or add a redirect.
- **Where:** The content editor or Navigation (use Fix), or Redirect manager
- **Who:** SEO / content editor

#### 10. Internal link points to a redirect

- **Code:** `link_to_redirect` · **Severity:** Improvement · **Category:** technical
- **What it evaluates:** A CMS-managed link pointing to an address that redirects.
- **Why it matters:** Visitors take an extra hop; linking to the final address is faster and cleaner.
- **How to fix:** Change the link to the redirect’s destination.
- **Where:** The content editor or Navigation (use Fix)
- **Who:** SEO / content editor

#### 11. Redirect loop

- **Code:** `redirect_loop` · **Severity:** Critical · **Category:** validation
- **What it evaluates:** Active redirects that lead back to where they started.
- **Why it matters:** Browsers stop with an error and the URL cannot be crawled.
- **How to fix:** Edit or deactivate one of the redirects in the loop.
- **Where:** Redirect manager
- **Who:** SEO (publish permission)

#### 12. Redirect chain

- **Code:** `redirect_chain` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** A redirect whose destination is itself redirected.
- **Why it matters:** Each extra hop slows visitors down and can stop crawlers following the chain.
- **How to fix:** Use “Flatten chains” in Redirect manager.
- **Where:** Redirect manager → Flatten chains
- **Who:** SEO (publish permission)

#### 13. Redirect to a missing page

- **Code:** `redirect_to_missing` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** A redirect to a path on our site with no published page.
- **Why it matters:** The redirect sends visitors to an address with no published page.
- **How to fix:** Point the redirect to a live page, or use 410 if the content is gone for good.
- **Where:** Redirect manager
- **Who:** SEO (publish permission)

#### 14. No page-specific social image

- **Code:** `missing_social_image` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** A product, project, job or legal page whose share image is the generic site image.
- **Why it matters:** Shares of this page show the generic site image instead of something recognisable.
- **How to fix:** Add a cover image to the content or choose a social image in Page optimization.
- **Where:** The content's cover image, or Page optimization → Social sharing
- **Who:** SEO / content editor

#### 15. Page has no main heading (H1)

- **Code:** `missing_h1` · **Severity:** Warning · **Category:** validation
- **What it evaluates:** A published page whose hero title (its H1) is empty.
- **Why it matters:** The page’s H1 comes from the hero title, which is empty.
- **How to fix:** Fill the hero title in Pages & sections.
- **Where:** Website content → page hero title
- **Who:** Content editor

#### 16. Empty heading in page text

- **Code:** `empty_heading` · **Severity:** Improvement · **Category:** validation
- **What it evaluates:** A legal page text containing a heading line (#, ##, ###) without words.
- **Why it matters:** A heading line with no text is announced to screen readers as an empty heading.
- **How to fix:** Remove the empty “#” line or add heading text.
- **Where:** Website content → Legal page text
- **Who:** Content editor

#### 17. No dedicated SEO title

- **Code:** `missing_seo_title` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** A page whose search title is just its plain name (no dedicated SEO title).
- **Why it matters:** The page uses its plain name as the search title. A descriptive title usually earns more clicks.
- **How to fix:** Write an SEO title that says what the page offers.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 18. Very short title

- **Code:** `title_short` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** Final title shorter than 15 characters.
- **Why it matters:** Short titles rarely tell searchers enough to choose this result.
- **How to fix:** Describe the page more specifically.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 19. Long title may be shortened in results

- **Code:** `title_long` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** Final title longer than 65 characters.
- **Why it matters:** Search engines truncate long titles by pixel width; the end may not be visible.
- **How to fix:** Put the most important words first. This is guidance, not a hard limit.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 20. Very short meta description

- **Code:** `description_short` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** Description shorter than 50 characters.
- **Why it matters:** A short description gives searchers little reason to click.
- **How to fix:** Summarise what the visitor will find on the page in a sentence or two.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 21. Long meta description may be shortened

- **Code:** `description_long` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** Description longer than 170 characters.
- **Why it matters:** Search engines usually show around 150-160 characters on desktop.
- **How to fix:** Keep the key message near the start. This is guidance, not a hard limit.
- **Where:** Page optimization → Search appearance
- **Who:** SEO editor

#### 22. No internal links point to this page

- **Code:** `orphan_page` · **Severity:** Improvement · **Category:** technical
- **What it evaluates:** An indexable page (not the home page) that no CMS-managed link points to.
- **Why it matters:** Pages without internal links are harder for visitors and crawlers to find.
- **How to fix:** Link to it from navigation, a related page or a section button.
- **Where:** Navigation, section buttons or related records (see Internal linking)
- **Who:** SEO / content editor

#### 23. Unclear URL slug

- **Code:** `unclear_slug` · **Severity:** Improvement · **Category:** editorial
- **What it evaluates:** A slug like item-2, untitled, page-3, only numbers, or ending in a number.
- **Why it matters:** Slugs like “item-2” or long strings of numbers say nothing about the page.
- **How to fix:** Use a short descriptive slug (a redirect from the old URL can be created when you change it).
- **Where:** The content editor (slug) + a 301 redirect
- **Who:** Content editor + SEO (redirect)

#### 24. Closed job is still published

- **Code:** `job_expired` · **Severity:** Warning · **Category:** technical
- **What it evaluates:** A published job opening whose closing date has passed.
- **Why it matters:** Expired job postings should be removed so they stop appearing in job search.
- **How to fix:** Unpublish or archive the job opening, or update its closing date.
- **Where:** Careers → the job opening (unpublish, archive or new closing date)
- **Who:** Content / HR

#### 25. Structured data note

- **Code:** `schema_warning` · **Severity:** Informational · **Category:** technical
- **What it evaluates:** A gap noted in the generated or custom JSON-LD.
- **Why it matters:** The generated or custom JSON-LD has a gap that may limit rich results.
- **How to fix:** See the note; add only information that is true and visible on the page.
- **Where:** The content fields, or Page optimization → Structured data
- **Who:** SEO; developer if the generated data itself is wrong

#### 26. Canonical points to another page

- **Code:** `canonical_elsewhere` · **Severity:** Informational · **Category:** technical
- **What it evaluates:** A valid custom canonical pointing to another page (page left out of the sitemap).
- **Why it matters:** This page asks search engines to index a different URL instead, so it is left out of the sitemap.
- **How to fix:** Fine if intentional (e.g. duplicate content). Otherwise clear the canonical.
- **Where:** Page optimization → Canonical & URL
- **Who:** SEO (publish permission)

#### 27. No target query planned

- **Code:** `missing_focus_keyword` · **Severity:** Informational · **Category:** editorial
- **What it evaluates:** No Focus query recorded for the page.
- **Why it matters:** The team has not recorded which search the page is meant to answer. Used for planning only.
- **How to fix:** Add a focus query in Page optimization.
- **Where:** Page optimization → Keywords & guidance
- **Who:** SEO editor



## 7.4 Common confusions explained

| Finding | What it means | Not to be confused with |
|---|---|---|
| **No dedicated SEO title** | The title is just the page's plain name — it exists, but is not descriptive. | A missing title. Our engine always produces a title; there is no "missing title" check. |
| **Duplicate search title** | Two indexable pages end up with the same title. | No dedicated SEO title (only one page affected). |
| **Published page has no meta description** (Critical) | No description at all, not even a site default. | **Duplicate meta description** (Warning), which includes pages that only use the site default. |
| **Image without alt text** | An informative image has no description. | **Generic alt text** in Image SEO (has alt text, but it is meaningless). |
| **Broken internal link** | A CMS link points to an address with no published page. | **Internal link points to a redirect** (the link works, but takes an extra hop). |
| **No internal links point to this page** (orphan) | No CMS-managed link reaches the page. | A page that is linked only from a template (which the engine cannot see). |
| **Invalid canonical URL** / **Canonical points to a page that is not available** (Critical) | The canonical is malformed, or points to a page we do not publish. | **Canonical points to another page** (Informational) — valid and maybe intentional. |

## 7.5 Why some findings need a developer

Most findings are fixed by the SEO team or content editors in the CMS. Ask a developer when:

- the **generated** structured data itself is wrong (not just missing content),
- a finding seems wrong — for example a template link the engine cannot see, or the known duplicate-image save error,
- the site-wide setup is involved (the server's `SITE_URL`, hosting redirects, HTTPS),
- a check should be changed or a new check added.


# Chapter 8 — SEO Tasks and Team Workflow

**Where:** SEO → **SEO tasks** (`/admin/seo/tasks`). Tasks can also be created from a finding with **Create task** in the Content audit.

## 8.1 Why tasks exist

Findings tell us *what is wrong*. Tasks tell us *who will fix it, by when, and who checked it*. Tasks are deliberately **separate** from findings:

> **A completed task does not resolve an audit finding.** "Completed" means the work was done and a reviewer accepted it. Whether the problem is really gone is decided only by the audit — when a saved audit no longer detects it, or when someone marks it Resolved and the re-check confirms it.

The task panel always shows the linked finding's own **Audit status**, so you can see both at once.

## 8.2 Permissions

| Action | Who |
|---|---|
| See tasks | Anyone with `seo.view` |
| Comment | `seo.edit` |
| Move **your own** task: To do → In progress → In review (and back from In review to In progress, or In progress to To do) | The assignee, with `seo.edit` |
| Create, edit details, assign, set priority and due date, delete | `seo.publish` (reviewers) |
| **Complete** a task (only from *In review*), send it back, reopen a completed task | `seo.publish` (reviewers) |

Tasks can only be assigned to active staff who can edit SEO. Every change is recorded in the activity log.

## 8.3 Creating a task from an audit finding

1. Content audit → find the finding → **Create task**.
2. The **New SEO task** dialog opens, already filled from the finding: the task name (check title and page), the details (the finding's message) and the page.
3. Choose **Assign to**, a **Due date** (optional), **Priority** (Low, Normal, High) and edit the details if needed.
4. Click **Create task**.

![Figure 46. New SEO task created from a real finding (Duplicate meta description on Tavqen ImageTool), assigned to the training account with High priority. The note at the top reminds you that completing a task does not mark a finding as fixed.](images/seo-manual/task-create.png)

You can also click **New task** on the SEO tasks screen to create a task without a finding (for example "Plan focus queries for all product pages").

## 8.4 The board

(See Figure 25 in Section 4.5 for the board.)

Columns: **To do**, **In progress**, **In review**, and (when shown) **Completed**. The filters choose open tasks / a single status / all, and everyone / assigned to me / one person. Overdue due dates are shown in red; high-priority tasks get a *High* badge; cards show the page and the linked finding's status.

## 8.5 The task panel and the four statuses

Click a card to open the panel. It shows status, priority, assignee, due date, creator, details, a **Page SEO** link to the page, the **Linked audit finding** with its audit status, a note box for status changes, the action buttons, and **Comments**.

![Figure 47. Task in To do. The assignee sees "Start work". Reviewers also see Delete task and Edit details.](images/seo-manual/task-todo.png)

| Status | Meaning | Buttons you may see |
|---|---|---|
| **To do** | Planned, not started. | **Start work** |
| **In progress** | Someone is working on it. | **Send for review** |
| **In review** | Work is done and waiting for a reviewer. | Reviewer: **Approve & complete**, **Request changes**. Assignee without review rights: **Withdraw from review** |
| **Completed** | A reviewer accepted the work. Shows "Completed … reviewed by …". | Reviewer: **Reopen** |

The optional **note** you type with a status change is saved as a comment — use it to explain what you did or what must change.

![Figure 48. The same task in review, with the assignee's note saved as a comment.](images/seo-manual/task-in-review.png)

![Figure 49. Completed: "Completed … reviewed by Training SEO". The linked finding still shows Audit status: Open — because the page's description has not actually been fixed and no audit has confirmed it.](images/seo-manual/task-completed.png)

## 8.6 Responsibilities

**Assignee**

1. Start the task when you begin (**Start work**).
2. Make the change in the CMS and **submit the page SEO for review** (or publish if you are allowed and your team rule permits).
3. Write a short note: what changed and where.
4. **Send for review**.

**Reviewer**

1. Open the page (Page SEO link) and check the change, previews and audit findings.
2. Publish the page SEO if it is right.
3. Check the linked finding: mark it **Resolved** (the system re-checks) or wait for the next saved audit.
4. **Approve & complete** — or **Request changes** with a note.

**Team rule (recommended):** the system allows a person to approve and publish their own work. For quality, agree that **someone other than the assignee reviews** whenever possible.

## 8.7 A practical collaboration example

1. **Monday:** Priya (reviewer) saves an audit. *Duplicate meta description* appears on four product pages. She creates one task per product page from the Content audit, assigns them to Arjun, priority *High*, due Friday.
2. **Tuesday:** Arjun clicks **Start work** on *Tavqen PDF*, fills the product summary in Products, writes an SEO title in Page optimization and clicks **Submit for review** on the page. On the task he writes "Summary + SEO title written; page submitted" and clicks **Send for review**.
3. **Wednesday:** Priya opens the page, checks the preview, clicks **Save & publish**, then sets the finding to **Resolved** — the system accepts it because the description is now unique. She clicks **Approve & complete** on the task.
4. **Friday:** the weekly saved audit confirms the remaining product pages, and the report shows the resolved issues for the week.

(Names are illustrative.)

# Chapter 9 — Search Performance and Google Search Console

## 9.1 What Google Search Console is

**Google Search Console** is Google's free tool for website owners. It shows how Google sees the site: which searches show our pages (impressions), how often people click, our average position, indexing problems, and more. It is used outside our CMS at search.google.com/search-console, after the site has been verified.

Our CMS helps with verification: paste the token from Search Console into **SEO settings → Verification & analytics → Google Search Console token**.

## 9.2 What our system accepts — CSV import only

**Direct connection: not currently available.** The Search performance screen shows Google Search Console as **Not connected**. A direct link (Google OAuth, property selection, scheduled sync) is **not built**. It would require a Google Cloud OAuth client with the read-only *webmasters.readonly* scope, stored as server environment variables — this is a future decision for developers.

**Keyword rank tracking: not available.** The only ranking information is the *average position* in imported reports.

**What works today:** importing Search Console's own **Performance → Search results → Export → Download CSV** files.

| Report | File in Google's ZIP | Key column | Used for |
|---|---|---|---|
| Queries | Queries.csv | Top queries | Top queries, query comparison, CTR opportunities |
| Pages | Pages.csv | Top pages | Top pages (linked to our page editor when the address matches our canonical domain), page comparison, CTR opportunities |
| Dates | Dates.csv | Date | The trend chart and site totals |

## 9.3 How to import

1. In Search Console: **Performance → Search results**, choose a date range (e.g. last 28 days), **Export → Download CSV**, and unzip the file.
2. In our CMS: SEO → **Search performance** → *Import a Search Console export* (needs `seo.publish`).
3. Choose **Report** (Queries.csv, Pages.csv or Dates.csv), enter **From** and **To** — exactly the date range you chose in Search Console — choose the **CSV file**, click **Import**.
4. Repeat for the other files of the same export.

Rules: UTF-8 CSV up to 5 MB; the header must match Search Console's format (e.g. *Top queries, Clicks, Impressions, CTR, Position*), otherwise the import is refused with an explanation. Each import is kept with its date range, file name, importer and time, and can be deleted (*Imported reports → Delete*).

## 9.4 How to read the metrics

| Metric | Read it as | Example (illustrative) |
|---|---|---|
| Clicks | People who came to the site from Google search. | 55 clicks to the home page. |
| Impressions | Times a page appeared in someone's results (even if not scrolled to). | 1,100 impressions. |
| CTR | Clicks ÷ impressions. Low CTR with many impressions = people see us but do not choose us. | 55 ÷ 1,100 = 5%. |
| Average position | Average rank of our best result (1 is top). Lower is better. A change from 12.5 to 7.2 is an improvement. | 7.2 |

The **Trend** panel (from Dates.csv) shows total clicks, impressions, CTR and **impression-weighted** average position for the imported period, with a chart (clicks and impressions each on their own scale) and a date filter.

## 9.5 Finding opportunities

- **CTR opportunities** panel (pages and queries): items that are **seen often but rarely clicked**. The rule is shown on screen: at least the median number of impressions for that report (minimum 50), a CTR at or below the report's median, and an average position between 1 and 20. Improving the title and description of these pages can earn more clicks — it is a pointer for review, not a prediction.
- **Pages with impressions but few clicks** — also visible by sorting the Top pages table mentally: high impressions, low CTR.

## 9.6 Comparing periods

When at least two imports of the same type exist, the **change between periods** panels compare the **latest** import with the **previous** one of the same type:

- **Gaining visibility** — items whose impressions increased (with *new* for items not in the previous file).
- **Losing visibility** — items whose impressions decreased (*not in latest* for items that disappeared).
- Each row shows impressions before → after, the change, clicks before → after, and position before → after.
- The totals line adds up the rows in each file. Search Console exports include only Google's **top rows** (up to 1,000), so use Dates.csv for true site totals.

## 9.7 Avoiding wrong conclusions

- **Small numbers swing a lot.** 2 clicks → 4 clicks is "+100%" but means nothing. Look for consistent changes over several months.
- **Compare equal periods** (e.g. 28 days vs the previous 28 days). Seasons and holidays matter.
- **Changes take time.** After publishing a new title, Google may take days or weeks to show it.
- **Correlation is not cause.** A drop may come from Google updates, competitors or fewer searches overall.
- **Engine data ≠ Google data.** A perfect hygiene score does not mean more clicks; the Search performance numbers are the only real search data in the system.

## 9.8 Illustrative example

> **Illustrative only** — the development copy contains no Search Console data, so these numbers are invented to explain the reading.

| Page | Impressions (prev → latest) | Clicks | Position |
|---|---|---|---|
| /what-we-build | 700 → 1,400 | 12 → 8 | 14.2 → 12.5 |

Reading: Google shows the page twice as often (good — visibility is growing) and its average position improved, but clicks fell and CTR is only 0.6%. The page would appear under **CTR opportunities**. Action: improve its SEO title and description (Chapter 6, Example 2), then compare the next period.

# Chapter 10 — Technical SEO Features

| Feature | Purpose | Main risk | Who / when to involve a developer |
|---|---|---|---|
| **Redirect management** (Redirect manager) | Send old addresses to new ones (301/302) or mark content gone (410). | Loops, chains, redirecting live pages by mistake, deleting redirects still in use. | SEO with `seo.publish`. Developer for redirects outside the CMS (domain moves, HTTPS, hosting). |
| **Sitemap** (Sitemap & robots, SEO settings → Sitemap) | List published, indexable pages for search engines. Generated on every request. | Excluding a content type by mistake; expecting drafts to appear. | Rarely needs a developer. |
| **robots.txt** (Sitemap & robots) | Tell crawlers which paths not to request. | `Disallow: /` hides the whole site; blocking a page you want removed. | `seo.manage_settings`. Involve a developer before any non-trivial rule. |
| **Canonical URLs** (Page optimization → Canonical & URL; SEO settings → Canonical domain) | Tell search engines which address is the main one. Automatic self-canonical for every page. | Pointing pages at the wrong address; wrong canonical domain on production. | `seo.publish`. Developer if `SITE_URL` is wrong on the server. |
| **Indexing directives** (Page optimization → Indexing; SEO settings → Default robots) | index/noindex, follow/nofollow, snippet and preview limits. | noindex on important pages; "Discourage indexing" left on. | `seo.publish`; confirmation dialogs protect high-impact changes. |
| **Structured data** (Structured data; Page optimization → Structured data; SEO settings → Organization) | Machine-readable facts about pages and the company. | Invented or invisible information violates Google's rules; custom blocks replace generated ones. | `seo.publish` for custom JSON-LD. Developer if the generated output is wrong. |
| **Image SEO** | Alt text, decorative flags, file name and size checks. | Generic or keyword-stuffed alt text. | SEO/content editors. |
| **Bulk import/export** | Edit many pages at once. | Overwriting newer work with *Replace*; non-UTF-8 files. | `seo.export` to download, `seo.publish` to apply. Imported values become *Needs review* drafts. |
| **SEO settings** | Site-wide defaults. | Site-wide mistakes affect every page. | `seo.manage_settings`; change rarely. |
| **History and revisions** | Page editor → Revision history; Redirect manager → History; robots.txt → Change history; the CMS activity log. | — | Use to see who changed what and to undo (robots.txt *Restore*, page *Discard changes*, redirect edits). |

## 10.1 Why these settings can hurt the site

- **robots.txt** errors stop Google from crawling pages; a full block can remove the site's visibility over time.
- **Redirect** mistakes send visitors to errors or the wrong page and waste the search value of old links.
- A wrong **canonical** tells Google to index a different address and drop this one.
- **noindex** removes a page from results; site-wide "Discourage indexing" removes everything.

The engine protects against the worst cases (validation, confirmations, critical audit findings), but the responsibility stays with the person who publishes. When in doubt, ask before you publish.

# Chapter 11 — SEO Reports and Measuring Progress

**Where:** SEO → **SEO reports** (`/admin/seo/reports`).

## 11.1 Generating a report

1. Choose **From** and **To**, or a preset: **Last 7 days**, **Last 30 days** (default), **Last 90 days**. Periods can be up to a year.
2. The report updates immediately. The line under the dates shows the period and when the report was generated.

## 11.2 Reading the sections

| Section | Source | What it tells you |
|---|---|---|
| **Audit activity in the period** | Saved records | Saved audits, **issues first detected** (new tracked issues), **issues resolved**, **outstanding now**; findings per severity in the first and last saved audit of the period. |
| **Site condition now** | SEO engine · live | Today's hygiene score, image SEO completion, pages without incoming links and broken internal links. **Describes today, not the start of the period.** |
| **Team work in the period** | Saved records | **Pages published** (SEO changes made live), **SEO changes** (saved edits and reviews), **Tasks completed**, and recent changes. |
| **Issues resolved in the period** | Saved records | Each resolved issue with its date and "verified by audit" when it was confirmed. |
| **Search performance** | Search Console import | Imported reports that overlap the period, with clicks and impressions per file. |

Figure 35 (Section 4.12) shows a real report from the development copy.

## 11.3 Exporting

- **Download CSV** — a spreadsheet with every figure, its section and its source, plus the list of resolved issues.
- **Print / save as PDF** — opens the browser's print dialog; choose *Save as PDF*.

## 11.4 What you can and cannot conclude

| You **can** say (examples) | You **cannot** say (examples) |
|---|---|
| "We resolved 18 tracked issues this month, all verified by the audit." | "Our rankings improved because we fixed 18 issues." |
| "Hygiene improved from 50 to 79." | "Google now sees our site as 79% healthy." |
| "Search Console shows 20% more impressions than the previous 28 days." | "Our SEO work caused the increase" (without further evidence). |
| "12 pages now have published, page-specific titles and descriptions." | "These pages are indexed" (check Search Console). |

## 11.5 Monthly review example (template)

1. Set the period to the last month. Download the CSV.
2. **Audit:** how many issues were detected and resolved? Did warnings go down between the first and last audit?
3. **Work:** pages published and tasks completed. Any overdue tasks?
4. **Condition now:** hygiene score, image SEO, orphan pages, broken links.
5. **Search Console:** import the latest month, compare with the previous month (Chapter 9), list CTR opportunities.
6. **Plan:** create next month's tasks: the top two groups in *Needs attention*, the top three CTR opportunities, and any page without incoming links.

# Chapter 12 — Recommended Daily, Weekly and Monthly Workflow

## 12.1 Daily (10–20 minutes)

1. **SEO overview** — Critical must be 0; read *Needs attention*.
2. **My work** — open overdue and high-priority tasks first.
3. Work on the top finding group or your tasks (Chapter 5 workflow).
4. **Reviewers:** check *Pending reviews* and tasks *In review*; approve, publish or send back.

## 12.2 Weekly

1. **Run & save audit** (someone with `seo.publish`) — keeps tracked issues and the trend current.
2. **Content audit** — go through new Open findings; assign or create tasks; ignore intentional ones with a reason.
3. **Page optimization** — filter *Incomplete SEO*; plan a few pages per week.
4. **Image SEO** — clear *Needs attention*.
5. **Internal linking** — check *No incoming links* and *With broken links*.
6. **Search performance** — import new Search Console exports if your team does weekly imports.
7. Review all items waiting for approval.

## 12.3 Monthly

1. **SEO reports** — last 30 days; download the CSV.
2. **Search performance** — import the month's Queries, Pages and Dates files; review *change between periods* and *CTR opportunities*.
3. Identify the most important pages needing improvement (high impressions, low CTR; services and products first).
4. **Sitemap & robots** — confirm the included/excluded lists look right.
5. **SEO settings** — quick check that "Discourage indexing" is off and the canonical domain is correct (production).
6. Plan next month's tasks with due dates.

# Chapter 13 — SEO Glossary for Beginners

| Term | Simple meaning |
|---|---|
| **301 redirect** | A permanent move: the old address always sends people to the new one, and search value moves with it. |
| **302 redirect** | A temporary move: the old address will come back. |
| **410 Gone** | The page was removed on purpose and will not come back. |
| **Alt text** | A short text description of an image, read by screen readers and used by search engines. |
| **Anchor text** | The clickable words of a link. "See our mobile app services" is better than "click here". |
| **Audit (SEO audit)** | An automatic check of the site for SEO problems. Ours has 27 checks. |
| **Average position** | The average rank of our result in Google (1 = top). From Search Console. |
| **Backlink** | A link from another website to ours. Not measured by our engine. |
| **Canonical URL** | The main address of a page, used when the same content is reachable at several addresses. |
| **Click** | Someone clicked our result in Google. |
| **Crawling** | A search engine robot visiting and reading pages. |
| **Crawler (Googlebot)** | The robot that crawls websites. |
| **CTR (click-through rate)** | Clicks ÷ impressions × 100. |
| **Decorative image** | An image that carries no information (e.g. a background shape); it gets an empty alt text on purpose. |
| **Dedicated SEO title** | A title written for search, instead of just the page's name. |
| **Finding** | One problem detected by the audit. When saved, it becomes a tracked issue. |
| **Focus query** | The main search a page is meant to answer. A planning field in our engine. |
| **H1, H2, H3** | Heading levels. H1 is the main heading (one per page); H2 and H3 structure the sections. |
| **Impression** | Our page appeared in someone's search results. |
| **Index / indexing** | Google's library of pages / the act of adding a page to it. |
| **Internal link** | A link from one Tavqen page to another Tavqen page. |
| **JSON-LD** | The format used for structured data, placed in the page's HTML. |
| **Meta description** | The short page summary search engines may show under the title. |
| **Meta title / SEO title** | The page title shown in search results and the browser tab. |
| **noindex** | An instruction telling search engines not to show a page in results. |
| **nofollow** | An instruction telling search engines not to follow the links on a page. |
| **Open Graph** | Tags that control how a page looks when shared on LinkedIn, Facebook, Slack, WhatsApp. |
| **Organic traffic** | Visitors from unpaid search results. |
| **Orphan page** | A page that no other page links to. |
| **Redirect** | An automatic forward from one address to another. |
| **Redirect chain / loop** | A → B → C (chain) or A → B → A (loop). Both are problems. |
| **Rich results** | Enhanced search results (e.g. with extra details) that structured data can make a page eligible for. |
| **robots.txt** | A file telling crawlers which paths they should not request. Controls crawling, not indexing. |
| **Schema markup / structured data** | Machine-readable facts about a page (e.g. "this is a software application"). |
| **Search Console** | Google's free tool showing how the site performs in Google Search. |
| **Search intent** | What the person searching actually wants (to learn, to compare, to buy, to contact). |
| **SERP** | Search engine results page. |
| **Sitemap (XML sitemap)** | A file listing the pages we want search engines to find. |
| **Slug** | The last part of a page address, e.g. `tavqen-pdf` in `/products/tavqen-pdf`. |
| **Site hygiene score** | Our internal score: share of indexable pages without critical or warning findings. |
| **Snippet** | The text shown under a result's title in Google. |
| **Tracked issue** | A saved finding with a status (Open, In progress, Resolved, Ignored). |
| **X card (Twitter card)** | Tags controlling how a page looks when shared on X. |

# Chapter 14 — Common Problems and Troubleshooting

Each answer says whether the cause is **our application** or **search engine behaviour**.

**1. "Run & save audit" shows an error.** *(Application — known issue.)* If one image is used several times on the same page without alt text, the engine produces identical findings, and saving them for the first time fails. On the development data this is the image *Screenshot 2026-10-27 183922* on the Tavqen PDF page. Workaround: add alt text to that image (Image SEO) — the duplicate findings disappear — then run the audit again. Report it to a developer so the engine can be fixed. Related symptom: a saved audit's counts (Findings over time, SEO reports) can include the same image finding more than once.

**2. Why is a page showing SEO issues?** *(Application.)* The audit found something in the page's current data. Open the page's **Audit findings** section; each finding explains why and how to fix it. Informational findings may be intentional.

**3. I fixed the page but the finding is still there.** *(Application.)* Check: (a) did you **publish** the SEO change, not just save a draft? (b) was the fix made in the right place (e.g. content summary vs SEO description)? (c) the Content audit shows **saved** findings — mark it Resolved (the system re-checks) or save a new audit. If the system refuses "still detects this issue", the problem really still exists.

**4. The task is completed but the finding still exists.** *(Application — by design.)* Tasks and findings are separate. Completing a task never resolves a finding. Fix the problem, publish, then resolve the finding (Chapter 8).

**5. A page is not appearing in Google.** *(Search engine behaviour, sometimes application.)* First check in our system: is the content **Published**? Is it **index** (Page optimization → Indexing)? Is it in the **sitemap** (Sitemap & robots → Included)? Is "Discourage indexing" off? Is it blocked in robots.txt? If all are fine, the decision is Google's: new pages can take time; use Search Console *URL inspection* to request indexing. Our engine cannot see Google's index.

**6. Search Console data is empty.** *(Application — expected.)* There is no direct connection. Nothing appears until someone imports Search Console CSV exports (Chapter 9). Also check that the import dates match the period you are viewing.

**7. A page has a good score but low traffic.** *(Search engine behaviour.)* The hygiene score only means "no serious problems we can detect". Traffic depends on demand for the topic, competition, content quality, backlinks and more. Use Search performance to see impressions and CTR, and improve content and targeting.

**8. Why is an image flagged?** *(Application.)* See the flags in Image SEO: missing alt text, generic alt text (e.g. "image", "screenshot", or the file name), alt text repeated on three or more images, larger than 400 KB, unclear file name, or not used anywhere.

**9. I cannot change indexing, canonical or custom JSON-LD.** *(Application — permissions.)* These are technical fields that need `seo.publish`. The message says "Only administrators can change indexing settings." Ask a reviewer.

**10. A page shows "No internal links" but the public page clearly has links.** *(Application — limitation.)* The engine counts only CMS-managed links. Breadcrumbs and standard template buttons are not counted (Section 4.10).

**11. The bulk import shows errors.** *(Application.)* Common causes: the file is not UTF-8; a `path` does not exist; a value is too long; `noindex` is not yes/no; a technical column without publish permission; duplicate paths in the file.

**12. Why should an editor not change technical settings without understanding them?** Indexing, canonical, robots.txt and redirect mistakes can remove pages — or the whole site — from Google, and recovery can take weeks. The system asks for confirmation on high-impact changes, but it cannot know your intention. If you are not sure, ask before publishing.

**13. My social share shows an old title or image.** *(Social platform behaviour.)* Platforms cache previews. Use the platform's preview/debug tool to refresh it.

**14. The page editor says "Changes not live yet".** *(Application.)* A draft exists that differs from the published version. Publish it, submit it for review, or **Discard changes**.
