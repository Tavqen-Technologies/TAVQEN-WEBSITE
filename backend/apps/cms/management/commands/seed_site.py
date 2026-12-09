"""
Idempotent seed of safe, structural site content.

* Page records and their section definitions are created by key only when
  missing - existing records are never modified.
* List-type content (navigation, services, FAQs, categories, product
  candidates, legal drafts) is only seeded when that table is empty, so
  anything an administrator deleted is not resurrected.
* No fabricated products, projects, people, clients, statistics or
  testimonials are created. Product candidates are seeded as private drafts
  without features.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.cms.models import FAQ, LegalPage, NavigationItem, PageContent, PageSection, SiteSettings
from apps.core.models import PublicationStatus as S
from apps.products.models import Product, ProductCategory
from apps.projects.models import ProjectCategory
from apps.seo.models import RedirectRule
from apps.services.models import Service


def item(title: str, description: str = "") -> dict:
    return {"title": title, "description": description}


PAGES: list[dict] = [
    {
        "key": "home",
        "title": "Home",
        "hero_eyebrow": "Software studio · Product company",
        "hero_title": "Technology that moves ideas forward.",
        "hero_subtitle": "We design and develop digital products and software solutions that turn meaningful ideas into reality.",
        "hero_cta_label": "Start a project",
        "hero_cta_url": "/contact",
        "hero_secondary_label": "Explore our products",
        "hero_secondary_url": "/products",
        "seo_title": "Tavqen Technology — Software studio & product company",
        "seo_description": "Tavqen Technology designs and develops web, mobile and custom software for clients, and builds its own digital products.",
        "sections": [
            {"key": "intro", "eyebrow": "Tavqen Technology", "title": "Two disciplines. One standard of craft.",
             "body": "Tavqen is a technology company that works in two directions at once: we build software for the organisations we partner with, and we design, ship and maintain products of our own. Each side sharpens the other."},
            {"key": "studio", "eyebrow": "01 — Software studio", "title": "We build for the people we partner with.",
             "body": "From the first conversation to production, we design and engineer web platforms, mobile applications, custom software and the systems behind them — with the care we would give our own products.",
             "cta_label": "What we build", "cta_url": "/what-we-build",
             "items": [item("Web & mobile applications"), item("Custom software & integrations"), item("Backend systems & APIs"), item("UI/UX & product design")]},
            {"key": "product_company", "eyebrow": "02 — Product company", "title": "We build for ourselves, too.",
             "body": "Alongside client work we develop our own software — focused, useful tools that we design, release and maintain for the long term.",
             "cta_label": "View products", "cta_url": "/products",
             "items": [item("Independent products"), item("Long-term maintenance"), item("Designed in-house")]},
            {"key": "what_we_build", "eyebrow": "What we build", "title": "A full range of digital capability.",
             "body": "Eight disciplines under one roof, so ideas move from concept to production without changing hands."},
            {"key": "featured_products", "eyebrow": "Products", "title": "Tools we design and maintain.",
             "body": "Our product line is in active development. Each product will appear here as it is announced."},
            {"key": "featured_projects", "eyebrow": "Projects", "title": "Selected work.",
             "body": "Case studies will be published here as projects are completed and cleared for sharing."},
            {"key": "capabilities", "eyebrow": "Technology", "title": "Modern, proven foundations.",
             "body": "We choose technology for longevity and fit — not novelty — and engineer for performance, security and maintainability.",
             "items": [item("Frontend", "React, TypeScript, modern CSS, WebGL / Three.js"),
                       item("Mobile", "Cross-platform and native mobile applications"),
                       item("Backend", "Python, Django, REST APIs, relational databases"),
                       item("Infrastructure", "Linux servers, Nginx, CI/CD, cloud deployment"),
                       item("Games & 3D", "Real-time 3D, interactive experiences, game engines"),
                       item("Design", "Product strategy, UX research, interface and motion design")]},
            {"key": "approach", "eyebrow": "How we work", "title": "A clear, collaborative process.",
             "items": [item("Discover", "We start by understanding the problem, the people involved and what success looks like."),
                       item("Design", "We shape the experience and the architecture together, validating decisions early."),
                       item("Build", "We develop in short, visible iterations with working software at every stage."),
                       item("Launch & evolve", "We release carefully, measure, and keep improving after go-live.")]},
            {"key": "philosophy", "eyebrow": "Philosophy", "title": "Useful first. Beautiful always. Built to last.",
             "body": "We believe good technology is quiet: it solves a real problem, respects the people who use it, and keeps working long after launch. Every detail — from a database index to a button's motion — is a decision worth making well."},
            {"key": "cta", "eyebrow": "Start a conversation", "title": "Have an idea worth building?",
             "body": "Tell us about it. We'll help you shape it into something real.",
             "cta_label": "Start a project", "cta_url": "/contact"},
        ],
    },
    {
        "key": "what-we-build",
        "title": "What We Build",
        "hero_eyebrow": "Capabilities",
        "hero_title": "Everything an idea needs to become software.",
        "hero_subtitle": "Design, engineering and delivery across web, mobile, games, backend systems and the cloud — connected into one coherent practice.",
        "hero_cta_label": "Discuss your project",
        "hero_cta_url": "/contact",
        "seo_description": "Web development, mobile apps, custom software, game development, UI/UX design, backend and API development, cloud deployment and digital product development.",
        "sections": [
            {"key": "overview", "eyebrow": "Overview", "title": "Connected capabilities.",
             "body": "Each discipline is strong on its own. Together they let us take responsibility for an entire product — from interface to infrastructure."},
            {"key": "technologies", "eyebrow": "Technologies", "title": "Our toolkit.",
             "body": "A focused, modern stack we know deeply.",
             "items": [item("React"), item("TypeScript"), item("Three.js"), item("Python"), item("Django"), item("REST APIs"), item("SQL databases"), item("Linux"), item("Nginx"), item("Docker"), item("Figma"), item("Git")]},
            {"key": "methodology", "eyebrow": "Methodology", "title": "How a project moves.",
             "items": [item("Understand", "Goals, users, constraints and risks are made explicit before a line of code."),
                       item("Shape", "Prototypes and architecture decisions are reviewed together."),
                       item("Iterate", "Short cycles deliver working software you can see and test."),
                       item("Harden", "Testing, security review, performance and accessibility checks."),
                       item("Release", "Careful deployment with monitoring and documentation."),
                       item("Support", "Maintenance and continued improvement after launch.")]},
            {"key": "related_projects", "eyebrow": "In practice", "title": "Related work.",
             "body": "Projects connected to these capabilities will be listed here as they are published."},
            {"key": "cta", "title": "Not sure which service you need?", "body": "Describe the outcome you want. We'll recommend the right approach.",
             "cta_label": "Talk to us", "cta_url": "/contact"},
        ],
    },
    {
        "key": "products",
        "title": "Products",
        "hero_eyebrow": "Tavqen products",
        "hero_title": "Software we design, build and maintain.",
        "hero_subtitle": "Focused tools created in-house at Tavqen — built with the same care we bring to every client engagement.",
        "seo_description": "Explore software products designed, developed and maintained by Tavqen Technology.",
        "sections": [
            {"key": "overview", "eyebrow": "Our approach", "title": "Small, focused, dependable.",
             "body": "Every Tavqen product starts with a single, well-defined job and does it properly. We publish each product here with its real status — in development, coming soon, or available."},
            {"key": "empty", "title": "Our first products are in development.",
             "body": "We're building our product line carefully. Products will be announced here with their status, platforms and official download links once they are ready."},
            {"key": "cta", "title": "Want to hear when we launch?", "body": "Get in touch and tell us what you'd like to see.",
             "cta_label": "Contact us", "cta_url": "/contact"},
        ],
    },
    {
        "key": "projects",
        "title": "Projects",
        "hero_eyebrow": "Work",
        "hero_title": "Built with intent. Shipped with care.",
        "hero_subtitle": "Client engagements, internal initiatives and experiments — each documented with the challenge, the approach and what we delivered.",
        "seo_description": "Client projects, internal projects and experiments by Tavqen Technology.",
        "sections": [
            {"key": "empty", "title": "Case studies are on their way.",
             "body": "We publish projects once they are complete and cleared for sharing. Check back soon, or start a project of your own."},
            {"key": "cta", "title": "Your project could be next.", "body": "Let's talk about what you want to build.",
             "cta_label": "Start a project", "cta_url": "/contact"},
        ],
    },
    {
        "key": "about",
        "title": "About",
        "hero_eyebrow": "About Tavqen",
        "hero_title": "People, ideas and the craft of building software.",
        "hero_subtitle": "Tavqen Technology is a software development studio and an independent product company, united by one commitment: building useful technology properly.",
        "seo_description": "About Tavqen Technology — our mission, vision, values and the team behind the work.",
        "sections": [
            {"key": "introduction", "eyebrow": "Who we are", "title": "A studio and a product company.",
             "body": "We partner with organisations to design and engineer their software, and we create products of our own. Working on both sides gives us empathy for clients and a product owner's sense of responsibility."},
            {"key": "story", "eyebrow": "Our story", "title": "Why Tavqen exists.",
             "body": "Tavqen was created around a simple conviction: that software should be built with the same attention to detail as any well-made object — considered, durable and genuinely useful."},
            {"key": "mission", "eyebrow": "Mission", "title": "To turn meaningful ideas into reliable, well-crafted technology.",
             "body": ""},
            {"key": "vision", "eyebrow": "Vision", "title": "To be a technology company people trust with the ideas that matter to them.",
             "body": ""},
            {"key": "values", "eyebrow": "Values", "title": "What guides our work.",
             "items": [item("Craft", "We care about details others overlook, because users feel them."),
                       item("Honesty", "We communicate clearly, estimate truthfully and never overpromise."),
                       item("Ownership", "We take responsibility for outcomes, not just tasks."),
                       item("Curiosity", "We keep learning, and we question assumptions — including our own."),
                       item("Longevity", "We build things that are maintainable long after launch.")]},
            {"key": "philosophy", "eyebrow": "Technology philosophy", "title": "Simple where possible. Sophisticated where it matters.",
             "body": "We favour clear architecture, proven tools and measurable quality. Complexity has to earn its place."},
            {"key": "team", "eyebrow": "Team", "title": "The people behind Tavqen.",
             "body": "Team profiles will be published here."},
            {"key": "journey", "eyebrow": "Journey", "title": "Milestones.",
             "body": "Our milestones will be recorded here as we reach them."},
            {"key": "cta", "title": "Let's build something together.", "cta_label": "Get in touch", "cta_url": "/contact"},
        ],
    },
    {
        "key": "careers",
        "title": "Careers",
        "hero_eyebrow": "Careers",
        "hero_title": "Grow with the work you're proud of.",
        "hero_subtitle": "Join a team that cares about craft, learning and building technology that's genuinely useful.",
        "hero_cta_label": "View open positions",
        "hero_cta_url": "#openings",
        "seo_description": "Careers at Tavqen Technology — open positions, internships and general applications.",
        "sections": [
            {"key": "culture", "eyebrow": "Culture", "title": "Thoughtful people, doing careful work.",
             "body": "We value clear thinking, kind collaboration and the patience to do things properly."},
            {"key": "why", "eyebrow": "Why Tavqen", "title": "What you can expect.",
             "items": [item("Meaningful work", "Contribute to both client solutions and our own products."),
                       item("Room to grow", "Learn across design, engineering and delivery."),
                       item("Ownership", "Real responsibility, with support when you need it."),
                       item("Craft", "Time and encouragement to do things well.")]},
            {"key": "approach", "eyebrow": "How we work", "title": "Our working approach.",
             "items": [item("Clarity", "Well-defined goals and honest communication."),
                       item("Collaboration", "Design and engineering work side by side."),
                       item("Feedback", "Regular, constructive review of work and ideas.")]},
            {"key": "openings", "eyebrow": "Open positions", "title": "Current openings.",
             "body": "There are no open positions right now. You're welcome to send a general application — we review them when new opportunities arise."},
            {"key": "internships", "eyebrow": "Internships", "title": "Internship opportunities.",
             "body": "Internships are listed alongside other openings when available."},
            {"key": "open_application", "eyebrow": "Open application", "title": "Don't see the right role?",
             "body": "Tell us about yourself and the kind of work you'd like to do."},
        ],
    },
    {
        "key": "contact",
        "title": "Contact",
        "hero_eyebrow": "Contact",
        "hero_title": "Let's start a conversation.",
        "hero_subtitle": "Tell us about your project, ask a question or propose a collaboration. Every message is read by our team.",
        "seo_description": "Contact Tavqen Technology to start a project, ask a question or discuss a collaboration.",
        "sections": [
            {"key": "start_project", "eyebrow": "Start a project", "title": "Tell us what you want to build.",
             "body": "Share your goals, scope and timeline. The more context you give, the more useful our first reply will be."},
            {"key": "general", "eyebrow": "General inquiries", "title": "Questions about Tavqen.",
             "body": "For anything else — our products, our work or our company — choose 'General inquiry' in the form."},
            {"key": "collaboration", "eyebrow": "Business collaboration", "title": "Partnerships.",
             "body": "Interested in partnering with us? Choose 'Business collaboration' and tell us what you have in mind."},
            {"key": "details", "eyebrow": "Contact details", "title": "Reach us directly."},
            {"key": "faq", "eyebrow": "FAQ", "title": "Frequently asked questions."},
        ],
    },
]

SERVICES = [
    ("Web Development", "web", "High-performance websites, web applications and platforms engineered for reliability, accessibility and scale.",
     "We build responsive, accessible web applications — from marketing sites to complex platforms — with clean architecture, strong performance and maintainable code.",
     ["React", "TypeScript", "Django", "REST APIs"]),
    ("Mobile Application Development", "mobile", "Mobile applications that feel native, perform smoothly and are a pleasure to use.",
     "We design and develop mobile applications with careful attention to interaction, performance and platform conventions.",
     ["iOS", "Android", "Cross-platform"]),
    ("Custom Software Development", "software", "Software shaped precisely around your workflows, data and goals.",
     "When off-the-shelf tools don't fit, we design and build software tailored to how your organisation actually works.",
     ["Python", "TypeScript", "SQL"]),
    ("Game Development", "game", "Interactive experiences and games with thoughtful mechanics and polished presentation.",
     "From concept and prototyping to production, we create games and real-time interactive experiences.",
     ["Real-time 3D", "WebGL", "Game engines"]),
    ("UI/UX Design", "design", "Interfaces that are clear, accessible and considered down to the smallest interaction.",
     "Research-informed product design: information architecture, interface design, prototyping and motion.",
     ["Figma", "Prototyping", "Design systems"]),
    ("Backend & API Development", "api", "Secure, well-documented backend systems and APIs that other software can depend on.",
     "We design data models, business logic, integrations and APIs with security, testing and documentation built in.",
     ["Python", "Django", "REST", "OpenAPI"]),
    ("Cloud & Deployment Solutions", "cloud", "Reliable infrastructure, automated deployment and the observability to keep it healthy.",
     "We set up hosting, CI/CD, backups, monitoring and security hardening so software stays fast and available.",
     ["Linux", "Nginx", "Docker", "CI/CD"]),
    ("Digital Product Development", "product", "From idea to launched product — strategy, design, engineering and iteration.",
     "We help shape product ideas into launched, maintainable products, applying what we learn building our own.",
     ["Product strategy", "MVP", "Iteration"]),
]

FAQS = [
    ("How do I start a project with Tavqen?", "Use the project inquiry form on this page. Share your goals, scope and timeline, and we will reply using your preferred contact method.", "Projects"),
    ("What kinds of projects do you take on?", "We work across web and mobile applications, custom software, games, UI/UX design, backend systems and APIs, and cloud deployment.", "Projects"),
    ("Do I need a detailed specification before contacting you?", "No. A clear description of the problem you want to solve is enough to begin. We can help shape scope and requirements together.", "Projects"),
    ("Where can I download Tavqen products?", "Each product page shows its current status. Download links appear only once a product is available and its official download has been verified.", "Products"),
    ("Can I apply if there are no open positions?", "Yes. You can send a general application from the Careers page and we will review it when suitable opportunities arise.", "Careers"),
]


# ---------------------------------------------------------------------------
# Phase 3 redesign: extra section definitions, created only when missing.
# Copy is neutral and descriptive - no testimonials, client claims, statistics,
# certifications, dates or salaries. Editors refine it in the CMS.
# ---------------------------------------------------------------------------


def ditem(title: str, description: str = "", **extra) -> dict:
    return {"title": title, "description": description, **extra}


REDESIGN_SECTIONS: dict[str, list[dict]] = {
    "home": [
        {"key": "hero_showcase", "eyebrow": "Showcase", "title": "Product showcase",
         "body": "Images shown in the scrolling strip under the home hero. Add genuine product or brand images in the media gallery."},
        {"key": "why", "eyebrow": "Why Tavqen?", "title": "Built to create.", "highlight": "Designed to evolve.",
         "body": "Six principles that shape how we think, build, and deliver digital products.",
         "cta_label": "Start a project with our team", "cta_url": "/contact",
         "items": [
             ditem("Product-First Mindset", "We prioritise core product value, practical workflows and real-world utility over unnecessary features.",
                   tag="Product-first", icon="product", points=["Problem-first approach to every feature", "Avoiding unnecessary feature bloat", "Built for long-term product viability"]),
             ditem("Modern Technology", "Built with proven technologies and scalable architecture for fast, secure and reliable digital products.",
                   tag="Production-grade", icon="software", points=["Type-safe, modular code architecture", "Fast loading, responsive interfaces", "Cloud-ready deployment"]),
             ditem("Creative Thinking", "We look for pragmatic solutions to technical challenges, tailored to your business goals.",
                   tag="Innovative solutions", icon="design", points=["Pragmatic system design and architecture", "Tailored technical problem solving", "Adaptable digital solutions"]),
             ditem("User-Focused Approach", "Interfaces designed for real people: clear, accessible and intuitive.",
                   tag="Intuitive UX", icon="users", points=["Simple, clear user flows", "Consistent experience across devices", "Accessible layouts and readable typography"]),
             ditem("Collaborative Teamwork", "We work as an extension of your team with transparent communication and regular progress updates.",
                   tag="Direct partnership", icon="message", points=["Direct, responsive communication", "Regular progress updates", "Partnership aligned with your goals"]),
             ditem("Continuous Improvement", "We keep refining our techniques, security practices and code quality as technology evolves.",
                   tag="Ongoing iteration", icon="refresh", points=["Proactive code and security reviews", "Iterative enhancements", "Ongoing technical support"]),
         ]},
        {"key": "testimonials", "eyebrow": "Client testimonials", "title": "What clients say", "is_visible": False,
         "body": "Hidden until genuine, consented testimonials are available."},
        {"key": "faq", "eyebrow": "Questions & answers", "title": "Frequently asked", "highlight": "questions.",
         "body": "Answers about how we work, how projects start and our products.",
         "cta_label": "Talk to us", "cta_url": "/contact", "note": "Still exploring?",
         "items": [ditem("Have a specific question?", "Tell us about your project and we will reply with next steps.")]},
    ],
    "about": [
        {"key": "direction", "eyebrow": "Direction", "title": "Our vision &", "highlight": "mission",
         "body": "The guiding foundation behind our engineering and client relationships."},
        {"key": "capabilities", "eyebrow": "What we build", "title": "Turning ideas into", "highlight": "practical technology solutions",
         "body": "From digital experiences to intelligent platforms.",
         "items": [ditem("Web Development", badge="Web", icon="web"), ditem("Mobile Applications", badge="Mobile", icon="mobile"),
                   ditem("Custom Software", badge="Engineering", icon="software"), ditem("Admin Dashboards", badge="Business tools", icon="folder"),
                   ditem("Digital Products", badge="Products", icon="product"), ditem("Cloud & Deployment", badge="Cloud", icon="cloud"),
                   ditem("UI/UX Design", badge="Design", icon="design"), ditem("Game Development", badge="Games", icon="game")]},
        {"key": "future", "eyebrow": "Looking ahead", "title": "Building today for a", "highlight": "more innovative tomorrow",
         "body": "We keep exploring new opportunities to create, innovate and grow.",
         "items": [ditem("Product Innovation", "Building and improving our own software products.", category="Products", icon="product"),
                   ditem("Research & Technology", "Exploring emerging technologies.", category="Research", icon="search"),
                   ditem("Lasting Partnerships", "Creating long-term partnerships with the teams we work with.", category="Partnerships", icon="users"),
                   ditem("Business Growth", "Growing carefully, one well-built project at a time.", category="Growth", icon="activity")]},
    ],
    "what-we-build": [
        {"key": "reasons", "eyebrow": "Why choose us", "title": "Why founders", "highlight": "choose Tavqen.",
         "body": "Business understanding, modern technology and thoughtful engineering, combined.",
         "items": [ditem("Clear ownership terms", "Access to your source code, repositories and documentation, with ownership agreed up front and no unnecessary lock-in.", icon="file"),
                   ditem("Built for performance and security", "Optimised architecture and secure development practices, designed to adapt as your business grows.", icon="shield"),
                   ditem("Transparent process", "Defined milestones, regular updates and working builds that keep you informed at every stage.", icon="activity"),
                   ditem("Engineering that understands your business", "Practical, maintainable solutions built around your goals and challenges.", icon="target")]},
    ],
    "products": [
        {"key": "principles", "eyebrow": "Why Tavqen products", "title": "Built with purpose. Developed around", "highlight": "real needs.",
         "body": "Useful software begins with understanding the people who use it.",
         "items": [ditem("User-focused thinking", "We start from the everyday task people need to complete and the friction they face.", eyebrow="Focus 01", tags=["Real tasks", "Friction mapping"]),
                   ditem("Practical experiences", "Clear workflows so people can focus on their task without clutter.", eyebrow="Focus 02", tags=["Clear workflows", "Less clutter"]),
                   ditem("Ownership & responsibility", "We build our products in-house and maintain what we publish.", eyebrow="Focus 03", tags=["Built in-house", "Direct ownership"]),
                   ditem("Continuous improvement", "Testing, bug reports and observed issues guide our releases.", eyebrow="Focus 04", tags=["Real testing", "Reliable updates"])]},
        {"key": "lifecycle", "eyebrow": "How we build", "title": "From idea to", "highlight": "useful software.",
         "body": "Every product moves through research, planning, engineering, testing, release and maintenance.",
         "cta_label": "Meet Tavqen", "cta_url": "/about",
         "items": [ditem("Research & discovery", "Understand intended users, their tasks and the real problem.", icon="search"),
                   ditem("Planning & design", "Define scope, user flows, requirements and technical structure.", icon="design"),
                   ditem("Development", "Build the planned functionality with clean, maintainable code.", icon="software"),
                   ditem("Testing & quality checks", "Verify functionality, usability, compatibility and edge cases.", icon="check"),
                   ditem("Release", "Prepare verified product details and official distribution.", icon="rocket"),
                   ditem("Maintenance & improvement", "Review feedback and issues, then plan fixes and updates.", icon="refresh")]},
    ],
    "contact": [
        {"key": "call", "eyebrow": "Talk to us about your project", "title": "Prefer a conversation?",
         "body": "Call or message us to discuss your project, roadmap and budget."},
    ],
}

# Design-era addresses (Phase 1) -> existing canonical pages. Created only when the
# source has no rule yet; an existing rule is never changed.
DESIGN_REDIRECTS = [
    ("/home", "/"), ("/company", "/about"), ("/services", "/what-we-build"), ("/service", "/what-we-build"),
    ("/product", "/products"), ("/our-work", "/projects"), ("/work", "/projects"), ("/career", "/careers"),
    ("/start-a-project", "/contact"), ("/project", "/contact"),
]


class Command(BaseCommand):
    help = "Seed structural site content (idempotent; never overwrites existing content)."

    @transaction.atomic
    def handle(self, *args, **options):
        created = []

        site = SiteSettings.load()
        if not site.tagline:
            site.tagline = "Technology that moves ideas forward."
            site.description = (
                "Tavqen Technology is a software development studio and independent product company "
                "building web, mobile and custom software."
            )
            site.footer_text = "A software development studio and independent product company."
            site.default_seo_title = "Tavqen Technology"
            site.default_seo_description = site.description
            site.save()
            created.append("site settings defaults")

        for order, spec in enumerate(PAGES):
            spec = dict(spec)
            sections = spec.pop("sections")
            page, was_created = PageContent.objects.get_or_create(
                key=spec["key"], defaults={**spec, "status": S.PUBLISHED, "display_order": order}
            )
            if was_created:
                created.append(f"page {page.key}")
            for s_order, section in enumerate(sections):
                _, sc = PageSection.objects.get_or_create(
                    page=page, key=section["key"], defaults={**section, "display_order": s_order}
                )
                if sc:
                    created.append(f"section {page.key}/{section['key']}")

        if not NavigationItem.objects.exists():
            # Redesign labels (Phase 3); URLs are the original ones. See apply_design_navigation.
            header = [("Home", "/"), ("Company", "/about"), ("Services", "/what-we-build"), ("Products", "/products"),
                      ("Our Work", "/projects"), ("Careers", "/careers"), ("Start a Project", "/contact")]
            for i, (label, url) in enumerate(header):
                NavigationItem.objects.create(label=label, url=url, location="header", display_order=i)
            footer = {
                "Company": [("About", "/about"), ("Careers", "/careers"), ("Contact", "/contact")],
                "Work": [("What We Build", "/what-we-build"), ("Products", "/products"), ("Projects", "/projects")],
            }
            for group, links in footer.items():
                for i, (label, url) in enumerate(links):
                    NavigationItem.objects.create(label=label, url=url, location="footer", group=group, display_order=i)
            for i, (label, url) in enumerate([("Privacy", "/legal/privacy-policy"), ("Terms", "/legal/terms-of-use")]):
                # Inactive until the corresponding legal page is written and published.
                NavigationItem.objects.create(label=label, url=url, location="legal", display_order=i, is_active=False)
            created.append("navigation")

        if not Service.objects.exists():
            for i, (title, icon, summary, description, tech) in enumerate(SERVICES):
                Service.objects.create(title=title, icon=icon, summary=summary, description=description,
                                       technologies=tech, status=S.PUBLISHED, display_order=i)
            created.append("services")

        if not FAQ.objects.exists():
            for i, (q, a, cat) in enumerate(FAQS):
                FAQ.objects.create(question=q, answer=a, category=cat, status=S.PUBLISHED, display_order=i)
            created.append("faqs")

        if not ProductCategory.objects.exists():
            for i, name in enumerate(["Productivity", "Media", "Utilities", "Security & Privacy"]):
                ProductCategory.objects.create(name=name, display_order=i)
            created.append("product categories")

        if not ProjectCategory.objects.exists():
            for i, name in enumerate(["Web", "Mobile", "Software", "Games", "Design"]):
                ProjectCategory.objects.create(name=name, display_order=i)
            created.append("project categories")

        if not Product.objects.exists():
            # Product *candidates* only: private drafts with no invented features.
            cats = {c.name: c for c in ProductCategory.objects.all()}
            for i, (name, cat) in enumerate([("Tavqen PDF", "Productivity"), ("Tavqen VPlayer", "Media"),
                                             ("Tavqen ImageTool", "Utilities"), ("Tavqen VPN", "Security & Privacy")]):
                Product.objects.create(name=name, category=cats.get(cat), status=S.DRAFT,
                                       lifecycle=Product.Lifecycle.IN_DEVELOPMENT, display_order=i)
            created.append("product candidates (drafts)")

        if not LegalPage.objects.exists():
            for title, slug in [("Privacy Policy", "privacy-policy"), ("Terms of Use", "terms-of-use")]:
                LegalPage.objects.create(
                    title=title, slug=slug, status=S.DRAFT,
                    body=f"# {title}\n\nThis document must be written and reviewed by Tavqen Technology "
                         "(ideally with legal counsel) before it is published.",
                )
            created.append("legal page drafts")

        pages = {p.key: p for p in PageContent.objects.all()}
        base_order = 100
        for key, sections in REDESIGN_SECTIONS.items():
            page = pages.get(key)
            if page is None:
                continue
            for i, section in enumerate(sections):
                _, sc = PageSection.objects.get_or_create(
                    page=page, key=section["key"], defaults={**section, "display_order": base_order + i}
                )
                if sc:
                    created.append(f"section {key}/{section['key']}")

        for source, destination in DESIGN_REDIRECTS:
            _, rc = RedirectRule.objects.get_or_create(
                source_path=source,
                defaults={"destination": destination, "redirect_type": RedirectRule.Type.PERMANENT,
                          "note": "Redesign: design-era address redirected to the existing page."},
            )
            if rc:
                created.append(f"redirect {source}")

        if created:
            self.stdout.write(self.style.SUCCESS("Seeded: " + ", ".join(created)))
        else:
            self.stdout.write("Nothing to seed - all content already exists.")
