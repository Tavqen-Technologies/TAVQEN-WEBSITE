/**
 * Interface text: the small pieces of public wording that are not part of a page's
 * hero or sections - button labels, empty states, form labels, confirmation and error
 * messages, badges and helper lines.
 *
 * This catalogue is the single source of the *default* wording. Administrators edit
 * any entry in Admin → Interface text; edited wording is stored in the CMS
 * (InterfaceText) and delivered with site settings as `ui_text`. A blank entry falls
 * back to the default here, so nothing can ever render empty.
 *
 * Placeholders in braces ({name}, {count}...) are filled in by the site.
 */
import { useCallback } from 'react'

import { useSiteSettings } from './queries'

export interface UiTextDef {
  group: string
  label: string
  text: string
  /** Placeholders the site fills in; shown in the editor. */
  vars?: string[]
  multiline?: boolean
}

const d = (group: string, label: string, text: string, extra: Partial<UiTextDef> = {}): UiTextDef => ({ group, label, text, ...extra })

const SHARED = 'Shared'
const DEFAULTS = 'Defaults for empty page fields'
const LAYOUT = 'Header & footer'
const HOME = 'Home'
const SERVICES = 'Services'
const PRODUCTS = 'Products'
const WORK = 'Our Work'
const COMPANY = 'Company'
const CAREERS = 'Careers'
const JOB = 'Careers: job page'
const CONTACT = 'Start a Project'
const INQUIRY = 'Start a Project: inquiry form'
const APPLY = 'Careers: application form'
const LEGAL = 'Legal pages'
const VISUALS = 'Service illustrations'

export const UI_TEXT = {
  // Shared
  'common.start_project': d(SHARED, 'Start a project button', 'Start a Project'),
  'common.back_home': d(SHARED, 'Back to home button', 'Back to home'),
  'common.view_product': d(SHARED, 'View product link', 'View Product'),
  'common.view_project': d(SHARED, 'View project link', 'View Project'),
  'common.clear_filters': d(SHARED, 'Clear filters button', 'Clear filters'),
  'common.opens_new_tab': d(SHARED, 'Screen-reader note for links opening a new tab', '(opens in a new tab)'),
  'common.skip_to_content': d(SHARED, 'Skip to content link (keyboard users)', 'Skip to content'),
  'common.loading_page': d(SHARED, 'Loading message', 'Loading page'),
  'common.current_page': d(SHARED, 'Screen-reader note for the current menu item', '(current page)'),
  'common.default_cta_title': d(SHARED, 'Closing banner fallback heading', 'Have an idea worth building?'),
  'common.default_cta_label': d(SHARED, 'Closing banner fallback button', 'Start a project'),

  // Header & footer
  'nav.home_label': d(LAYOUT, 'Logo link label (screen readers)', '{site} — home', { vars: ['site'] }),
  'nav.menu': d(LAYOUT, 'Mobile menu label', 'Site menu'),
  'footer.description': d(LAYOUT, 'Footer description fallback', 'A software development studio and independent product company.', { multiline: true }),
  'footer.links_heading': d(LAYOUT, 'Heading for footer links without a column', 'Links'),
  'footer.services_heading': d(LAYOUT, 'Services column heading', 'Services'),
  'footer.products_heading': d(LAYOUT, 'Products & inquiries column heading', 'Products & Inquiries'),
  'footer.inquire': d(LAYOUT, 'Inquiry link in footer', 'Inquire / Start a Project'),
  'footer.rights': d(LAYOUT, 'Copyright line ending (fallback)', 'All rights reserved.'),
  'footer.accepting': d(LAYOUT, 'Availability line (fallback)', 'Accepting new projects'),
  'footer.legal_label': d(LAYOUT, 'Legal links label (screen readers)', 'Legal'),

  // Home
  'home.showcase_label': d(HOME, 'Hero showcase label (screen readers)', 'Product showcase'),
  'home.showcase_play': d(HOME, 'Showcase play button', 'Play showcase'),
  'home.showcase_pause': d(HOME, 'Showcase pause button', 'Pause showcase'),
  'home.products_empty': d(HOME, 'No products yet', 'Our first products will be listed here as they are announced.'),
  'home.screenshots_pending': d(HOME, 'Product without screenshots', 'Screenshots of {name} will be published when it is released.', { vars: ['name'] }),
  'home.work_empty': d(HOME, 'No case studies yet', 'Case studies are published once projects are complete and cleared for sharing.'),
  'home.principle': d(HOME, 'Principle tag fallback', 'Principle'),
  'home.core_principle': d(HOME, 'Principle detail label', 'Core Principle {n}', { vars: ['n'] }),
  'home.principles_label': d(HOME, 'Principles tab list label (screen readers)', 'Principles'),
  'home.previous_principle': d(HOME, 'Previous principle button', 'Previous principle'),
  'home.next_principle': d(HOME, 'Next principle button', 'Next principle'),
  'home.step_short': d(HOME, 'Process step medallion', 'STEP {n}', { vars: ['n'] }),
  'home.step_of': d(HOME, 'Process step counter', 'Step {n} of {count}', { vars: ['n', 'count'] }),
  'faq.search_label': d(HOME, 'FAQ search label (screen readers)', 'Search frequently asked questions'),
  'faq.search_placeholder': d(HOME, 'FAQ search placeholder', 'Search questions…'),
  'faq.all_topics': d(HOME, 'FAQ "all topics" filter', 'All'),
  'faq.filter_label': d(HOME, 'FAQ topic filter label (screen readers)', 'Filter by topic'),
  'faq.card_eyebrow': d(HOME, 'FAQ help card eyebrow (fallback)', 'Still exploring?'),
  'faq.no_results_title': d(HOME, 'FAQ no results heading', 'No matching questions found'),
  'faq.no_results_body': d(HOME, 'FAQ no results text', 'Try another keyword or reset the topic filter.'),
  'faq.reset': d(HOME, 'FAQ reset filters button', 'Reset Filters'),

  // Services
  'services.select': d(SERVICES, 'Service selector label', 'Select service:'),
  'services.highlight': d(SERVICES, 'Service highlight label', 'Service Highlight:'),
  'services.live_showcase': d(SERVICES, 'Live showcase badge', 'Live Showcase'),
  'services.core_commitment': d(SERVICES, 'Core commitment label', 'Core Commitment'),
  'services.badge_fallback': d(SERVICES, 'Service badge fallback', 'Service'),
  'services.challenge_eyebrow': d(SERVICES, 'Service detail: challenge eyebrow', 'Common industry bottleneck'),
  'services.challenge_title': d(SERVICES, 'Service detail: challenge heading', 'The challenge'),
  'services.approach_eyebrow': d(SERVICES, 'Service detail: approach eyebrow', 'Our approach'),
  'services.approach_title': d(SERVICES, 'Service detail: approach heading', 'How we engineer it'),
  'services.deliverables_title': d(SERVICES, 'Service detail: deliverables heading', 'What ships with this service'),
  'services.process_eyebrow': d(SERVICES, 'Service detail: process eyebrow', 'Execution cadence'),
  'services.process_title': d(SERVICES, 'Service detail: process heading', 'How we take it to production'),
  'services.stack_eyebrow': d(SERVICES, 'Service detail: technology eyebrow', 'Production stack'),
  'services.request_scope': d(SERVICES, 'Service detail: scope button', 'Request technical scope'),
  'services.related_title': d(SERVICES, 'Service detail: related services heading', 'Explore related services'),
  'services.view_all': d(SERVICES, 'View all services link', 'View all services'),

  // Products
  'products.suite': d(PRODUCTS, 'Product suite label', 'Product Suite'),
  'products.search_label': d(PRODUCTS, 'Product search label (screen readers)', 'Search products'),
  'products.search_placeholder': d(PRODUCTS, 'Product search placeholder', 'Search products…'),
  'products.filter_status': d(PRODUCTS, 'Status filter label (screen readers)', 'Filter by status'),
  'products.filter_category': d(PRODUCTS, 'Category filter label (screen readers)', 'Filter by category'),
  'products.no_match': d(PRODUCTS, 'No products match the filters', 'No products match your filters.'),
  'products.back': d(PRODUCTS, 'Product detail: back link', 'Back to All Products'),
  'products.explore': d(PRODUCTS, 'Product detail: explore products button', 'Explore Products'),
  'products.screenshots': d(PRODUCTS, 'Product detail: screenshots heading', 'Screenshots'),
  'products.release_notes': d(PRODUCTS, 'Product detail: updates eyebrow', 'Release notes'),
  'products.updates': d(PRODUCTS, 'Product detail: updates heading', 'Product updates'),
  'products.catalogue': d(PRODUCTS, 'Product detail: more products eyebrow', 'Product Catalogue'),
  'products.more': d(PRODUCTS, 'Product detail: more products heading', 'More Tavqen products'),
  'products.view_all': d(PRODUCTS, 'View all products link', 'View all products'),
  'products.downloads_in_development': d(PRODUCTS, 'Downloads note: in development', 'This product is in development. Downloads will be published here when it is ready.'),
  'products.downloads_coming_soon': d(PRODUCTS, 'Downloads note: coming soon', 'This product is coming soon. Official downloads will appear here at launch.'),
  'products.downloads_available': d(PRODUCTS, 'Downloads note: available', 'Official download links will appear here once verified.'),
  'products.downloads_discontinued': d(PRODUCTS, 'Downloads note: discontinued', 'This product has been discontinued and is no longer offered for download.'),

  // Our work
  'work.search_label': d(WORK, 'Project search label (screen readers)', 'Search projects'),
  'work.search_placeholder': d(WORK, 'Project search placeholder', 'Search projects…'),
  'work.no_selection': d(WORK, 'No projects in the selection', 'No projects in this selection'),
  'work.all_projects': d(WORK, 'All projects label', 'All Projects'),
  'work.timeline_hint': d(WORK, 'Timeline hint', 'Click any milestone or scroll to inspect projects.'),
  'work.previous': d(WORK, 'Previous project button', 'Previous project'),
  'work.next': d(WORK, 'Next project button', 'Next project'),
  'work.back': d(WORK, 'Project detail: back link', 'Back to Our Work'),
  'work.key_impact': d(WORK, 'Project detail: impact label', 'Key Impact'),
  'work.tech_stack': d(WORK, 'Project detail: technology label', 'Technology Stack'),
  'work.view_live': d(WORK, 'Project detail: live link', 'View it live'),
  'work.source': d(WORK, 'Project detail: repository link', 'Source repository'),
  'work.case_study': d(WORK, 'Project detail: case study label', 'Case study'),
  'work.gallery': d(WORK, 'Project detail: gallery heading', 'Gallery'),
  'work.more': d(WORK, 'Project detail: more work heading', 'More of our work'),
  'work.view_all': d(WORK, 'View all work link', 'View all work'),
  'work.cta_body': d(WORK, 'Project detail: closing text', 'Tell us what you want to build and we will reply with next steps.'),
  'work.explore_all': d(WORK, 'Project detail: explore all button', 'Explore All Projects'),

  // Company
  'about.team_soon': d(COMPANY, 'Team section without profiles', 'Team profiles coming soon.'),

  // Careers
  'careers.tech_stack': d(CAREERS, 'Job card: technology label', 'Tech stack you’ll work with'),
  'careers.closes': d(CAREERS, 'Job card: closing date', 'Applications close'),
  'careers.rolling': d(CAREERS, 'Job card: no closing date', 'Applications reviewed on a rolling basis'),
  'careers.view_role': d(CAREERS, 'Job card: view role link', 'View role & apply'),
  'careers.all_departments': d(CAREERS, '"All departments" filter', 'All'),
  'careers.general_department': d(CAREERS, 'Department fallback', 'General'),
  'careers.filter_label': d(CAREERS, 'Department filter label (screen readers)', 'Filter by department'),
  'careers.none_title': d(CAREERS, 'No open positions heading', 'No open positions right now.'),
  'careers.none_body': d(CAREERS, 'No open positions text (fallback)', 'We are always happy to hear from talented people — send a general application below.'),
  'careers.pitch': d(CAREERS, 'Pitch yourself button', 'Pitch yourself'),
  'careers.pitch_note': d(CAREERS, 'Pitch yourself note', 'We are always happy to hear from talented people.'),

  // Job detail
  'job.apply': d(JOB, 'Apply button and form heading', 'Apply for this role'),
  'job.about_role': d(JOB, 'About the role label (screen readers)', 'About the role'),
  'job.responsibilities': d(JOB, 'Responsibilities heading', 'Responsibilities'),
  'job.requirements': d(JOB, 'Requirements heading', 'Requirements'),
  'job.nice_to_have': d(JOB, 'Nice to have heading', 'Nice to have'),
  'job.tech_stack': d(JOB, 'Tech stack label (screen readers)', 'Tech stack'),

  // Contact
  'contact.idea': d(CONTACT, 'Hero card: idea label', 'Your Idea'),
  'contact.read_by_person': d(CONTACT, 'Hero card: reassurance badge', 'Read by a person'),
  'contact.no_channels': d(CONTACT, 'No direct contact details published', 'Use the form — it goes straight to our team.'),
  'contact.follow': d(CONTACT, 'Social links heading', 'Follow Tavqen'),
  'contact.next_steps': d(CONTACT, 'What happens next heading', 'What happens next'),
  'contact.apply_careers': d(CONTACT, 'Careers link', 'Apply on the Careers page'),
  'contact.opens_whatsapp': d(CONTACT, 'Screen-reader note for the WhatsApp link', '(opens WhatsApp in a new tab)'),

  // Project inquiry form
  'inquiry.form_label': d(INQUIRY, 'Form label (screen readers)', 'Project inquiry form'),
  'inquiry.topic_legend': d(INQUIRY, 'Topic question', 'What would you like to talk about?'),
  'inquiry.topic_project': d(INQUIRY, 'Topic: project', 'Start a project'),
  'inquiry.topic_general': d(INQUIRY, 'Topic: general', 'General inquiry'),
  'inquiry.topic_collaboration': d(INQUIRY, 'Topic: collaboration', 'Collaboration'),
  'inquiry.services_legend': d(INQUIRY, 'Services question', 'Which services do you need?'),
  'inquiry.services_hint': d(INQUIRY, 'Services hint', 'Choose one or more.'),
  'inquiry.services_selected': d(INQUIRY, 'Services selected counter', '{count} selected', { vars: ['count'] }),
  'inquiry.service_web': d(INQUIRY, 'Service: web', 'Web application'),
  'inquiry.service_mobile': d(INQUIRY, 'Service: mobile', 'Mobile application'),
  'inquiry.service_software': d(INQUIRY, 'Service: custom software', 'Custom software'),
  'inquiry.service_ai': d(INQUIRY, 'Service: AI', 'AI solutions & automation'),
  'inquiry.service_game': d(INQUIRY, 'Service: games', 'Game development'),
  'inquiry.service_design': d(INQUIRY, 'Service: design', 'UI/UX design'),
  'inquiry.service_backend': d(INQUIRY, 'Service: backend', 'Backend & APIs'),
  'inquiry.service_cloud': d(INQUIRY, 'Service: cloud', 'Cloud & deployment'),
  'inquiry.service_product': d(INQUIRY, 'Service: digital product', 'Digital product'),
  'inquiry.service_other': d(INQUIRY, 'Service: other', 'Something else'),
  'inquiry.name': d(INQUIRY, 'Name label', 'Name'),
  'inquiry.email': d(INQUIRY, 'Email label', 'Email'),
  'inquiry.company': d(INQUIRY, 'Company label', 'Company'),
  'inquiry.phone': d(INQUIRY, 'Phone label', 'Phone / WhatsApp'),
  'inquiry.budget': d(INQUIRY, 'Budget label', 'Budget range'),
  'inquiry.timeline': d(INQUIRY, 'Timeline label', 'Desired timeline'),
  'inquiry.select': d(INQUIRY, 'Dropdown placeholder', 'Select…'),
  'inquiry.description_project': d(INQUIRY, 'Description label (project)', 'Project description'),
  'inquiry.description_message': d(INQUIRY, 'Description label (other topics)', 'Message'),
  'inquiry.description_hint': d(INQUIRY, 'Description hint (project)', 'What are you building, who is it for, and what does success look like?'),
  'inquiry.reference_url': d(INQUIRY, 'Reference URL label', 'Reference URL'),
  'inquiry.contact_method': d(INQUIRY, 'Contact method label', 'Preferred contact method'),
  'inquiry.contact_email': d(INQUIRY, 'Contact method: email', 'Email'),
  'inquiry.contact_phone': d(INQUIRY, 'Contact method: phone', 'Phone'),
  'inquiry.contact_video': d(INQUIRY, 'Contact method: video', 'Video call'),
  'inquiry.privacy': d(INQUIRY, 'Privacy note', 'We only use your details to respond to this message.'),
  'inquiry.submit': d(INQUIRY, 'Submit button', 'Send message'),
  'inquiry.sending': d(INQUIRY, 'Submit button while sending', 'Sending…'),
  'inquiry.success_title': d(INQUIRY, 'Success heading', 'Thank you — your message is with us.'),
  'inquiry.success_body': d(INQUIRY, 'Success text', 'We read every message and will reply using the contact method you chose.', { multiline: true }),
  'inquiry.reference': d(INQUIRY, 'Reference number label', 'Your reference:'),
  'inquiry.reference_hint': d(INQUIRY, 'Reference number hint', 'Mention it if you follow up, so we can find your message quickly.'),
  'inquiry.send_another': d(INQUIRY, 'Send another message button', 'Send another message'),
  'inquiry.err_name': d(INQUIRY, 'Error: name', 'Please enter your name.'),
  'inquiry.err_email': d(INQUIRY, 'Error: email', 'Enter a valid email address.'),
  'inquiry.err_phone': d(INQUIRY, 'Error: phone', 'Enter a valid phone number.'),
  'inquiry.err_description': d(INQUIRY, 'Error: description too short', 'Please share at least a couple of sentences (20+ characters).'),
  'inquiry.err_url': d(INQUIRY, 'Error: URL', 'Enter a full URL, starting with https://'),
  'inquiry.err_services': d(INQUIRY, 'Error: no service selected', 'Select at least one service.'),
  'inquiry.err_phone_needed': d(INQUIRY, 'Error: phone needed for calls', 'Add a phone number so we can call you.'),
  'inquiry.err_fields': d(INQUIRY, 'Error: server rejected fields', 'Please correct the highlighted fields.'),
  'inquiry.err_generic': d(INQUIRY, 'Error: unexpected', 'Something went wrong. Please try again.'),

  // Job application form
  'apply.position': d(APPLY, 'Position label', 'Position'),
  'apply.general': d(APPLY, 'General application option', 'General application'),
  'apply.role_interest': d(APPLY, 'Role of interest label', 'Role you’re interested in'),
  'apply.role_placeholder': d(APPLY, 'Role of interest placeholder', 'e.g. Frontend engineer'),
  'apply.name': d(APPLY, 'Name label', 'Full name'),
  'apply.email': d(APPLY, 'Email label', 'Email'),
  'apply.phone': d(APPLY, 'Phone label', 'Phone'),
  'apply.portfolio': d(APPLY, 'Portfolio label', 'Portfolio URL'),
  'apply.linkedin': d(APPLY, 'LinkedIn label', 'LinkedIn URL'),
  'apply.cover': d(APPLY, 'Cover message label', 'Cover message'),
  'apply.cover_hint': d(APPLY, 'Cover message hint', 'Tell us about yourself and why you’d like to work with us.'),
  'apply.consent': d(APPLY, 'Consent checkbox', 'I consent to Tavqen Technology storing and processing my application, including my résumé, for recruitment purposes. I can ask for it to be deleted at any time.', { multiline: true }),
  'apply.success_title': d(APPLY, 'Success heading', 'Application received — thank you.'),
  'apply.success_body': d(APPLY, 'Success text', 'We’ll review it carefully and get in touch if there’s a match.', { multiline: true }),
  'apply.another': d(APPLY, 'Submit another button', 'Submit another application'),
  'apply.invalid_file': d(APPLY, 'Error: invalid résumé file', 'Invalid file.'),

  // Legal
  'legal.home': d(LEGAL, 'Back link', 'Home'),
  'legal.effective': d(LEGAL, 'Effective date prefix', 'Effective'),
  'legal.updated': d(LEGAL, 'Last updated prefix', 'Last updated'),

  // Service illustrations (decorative labels inside the drawn service visuals)
  'visual.fast_loading': d(VISUALS, 'Web visual badge', 'Fast loading'),
  'visual.responsive': d(VISUALS, 'Web visual badge', 'Responsive UI'),
  'visual.ai_workflow': d(VISUALS, 'AI visual title', 'AI workflow'),
  'visual.architecture': d(VISUALS, 'Backend visual title', 'Architecture console'),
  'visual.secure': d(VISUALS, 'Backend visual badge', 'Secure by design'),
  'visual.canvas': d(VISUALS, 'Game visual title', 'INTERACTIVE CANVAS'),
  'visual.engine': d(VISUALS, 'Game visual badge', 'Game engine'),

  // ---- additional entries (grouped with the pages they belong to) ----
  'nav.primary': d(LAYOUT, 'Main menu label (screen readers)', 'Primary'),
  'nav.open_menu': d(LAYOUT, 'Mobile menu open button (screen readers)', 'Open menu'),
  'nav.close_menu': d(LAYOUT, 'Mobile menu close button (screen readers)', 'Close menu'),
  'footer.heading': d(LAYOUT, 'Footer heading (screen readers)', 'Footer'),
  'footer.app_badge': d(LAYOUT, 'Badge for available products', 'App'),

  'products.highlight_label': d(PRODUCTS, 'Hero category chips label (screen readers)', 'Highlight products by category'),
  'products.all_category': d(PRODUCTS, 'Hero "all" category chip', 'All Products'),
  'products.catalogued_one': d(PRODUCTS, 'Hero product count (one)', '{count} catalogued product', { vars: ['count'] }),
  'products.catalogued_other': d(PRODUCTS, 'Hero product count (several)', '{count} catalogued products', { vars: ['count'] }),
  'products.status_all': d(PRODUCTS, 'Status filter: all', 'All'),
  'products.status_available': d(PRODUCTS, 'Status filter: available', 'Available'),
  'products.status_coming_soon': d(PRODUCTS, 'Status filter: coming soon', 'Coming Soon'),
  'products.status_in_development': d(PRODUCTS, 'Status filter: in development', 'In Development'),
  'products.status_discontinued': d(PRODUCTS, 'Status filter: discontinued', 'Discontinued'),
  'products.all_categories': d(PRODUCTS, 'Category filter: all', 'All categories'),
  'products.loading': d(PRODUCTS, 'List loading text', 'Loading products…'),
  'products.count_one': d(PRODUCTS, 'Result count (one)', '{count} product', { vars: ['count'] }),
  'products.count_other': d(PRODUCTS, 'Result count (several)', '{count} products', { vars: ['count'] }),
  'products.count_filtered_one': d(PRODUCTS, 'Filtered result count (one)', '{count} product match your filters', { vars: ['count'] }),
  'products.count_filtered_other': d(PRODUCTS, 'Filtered result count (several)', '{count} products match your filters', { vars: ['count'] }),
  'products.no_match_hint': d(PRODUCTS, 'No products match: hint', 'Try a different search or clear the filters.'),
  'products.empty_title': d(PRODUCTS, 'No products yet (fallback heading)', 'Our first products are in development.'),
  'products.download_for': d(PRODUCTS, 'Download button with platform', '{label} for {platform}', { vars: ['label', 'platform'] }),
  'products.contact_about': d(PRODUCTS, 'Product contact button', 'Contact us about {name}', { vars: ['name'] }),
  'products.visit_website': d(PRODUCTS, 'Product website link', 'Visit product website'),
  'products.previous_screen': d(PRODUCTS, 'Previous screenshot button (screen readers)', 'Previous screen'),
  'products.next_screen': d(PRODUCTS, 'Next screenshot button (screen readers)', 'Next screen'),
  'products.overview': d(PRODUCTS, 'Product detail: overview eyebrow', 'Overview'),
  'products.about': d(PRODUCTS, 'Product detail: about heading', 'About {name}', { vars: ['name'] }),
  'products.features_eyebrow': d(PRODUCTS, 'Product detail: features eyebrow', 'Features & Benefits'),
  'products.features_title': d(PRODUCTS, 'Product detail: features heading', 'What {name} helps you do.', { vars: ['name'] }),

  'services.challenge_section': d(SERVICES, 'Challenge section label (screen readers)', 'Challenge and approach'),
  'services.deliverables_eyebrow': d(SERVICES, 'Service detail: deliverables eyebrow', 'Scope & deliverables'),
  'services.process_section': d(SERVICES, 'Process section label (screen readers)', 'Process and technology'),
  'services.stack_title': d(SERVICES, 'Service detail: technology heading', 'Tools & frameworks'),

  'work.filter_category': d(WORK, 'Category filter label (screen readers)', 'Filter projects by category'),
  'work.filter_type': d(WORK, 'Type filter label (screen readers)', 'Filter by type'),
  'work.filter_stage': d(WORK, 'Stage filter label (screen readers)', 'Filter by stage'),
  'work.kind_all': d(WORK, 'Type filter: all', 'All work'),
  'work.kind_client': d(WORK, 'Type filter: client', 'Client'),
  'work.kind_internal': d(WORK, 'Type filter: internal', 'Internal'),
  'work.kind_experimental': d(WORK, 'Type filter: experimental', 'Experimental'),
  'work.stage_any': d(WORK, 'Stage filter: any', 'Any stage'),
  'work.stage_completed': d(WORK, 'Stage filter: completed', 'Completed'),
  'work.stage_in_development': d(WORK, 'Stage filter: in development', 'In development'),
  'work.match_one': d(WORK, 'Filtered count (one)', '{count} project matches your filters.', { vars: ['count'] }),
  'work.match_other': d(WORK, 'Filtered count (several)', '{count} projects match your filters.', { vars: ['count'] }),
  'work.match_query_one': d(WORK, 'Search count (one)', '{count} project matches your filters for “{query}”.', { vars: ['count', 'query'] }),
  'work.match_query_other': d(WORK, 'Search count (several)', '{count} projects match your filters for “{query}”.', { vars: ['count', 'query'] }),
  'work.no_selection_hint': d(WORK, 'No projects in selection: hint', 'Switch back to All Projects to explore all published work.'),
  'work.empty_title': d(WORK, 'No case studies yet (fallback heading)', 'Case studies are on their way.'),
  'work.portfolio': d(WORK, 'Timeline hub label', 'Portfolio'),
  'work.count_one': d(WORK, 'Timeline project count (one)', '{count} Project', { vars: ['count'] }),
  'work.count_other': d(WORK, 'Timeline project count (several)', '{count} Projects', { vars: ['count'] }),
  'work.meta_type': d(WORK, 'Project detail: type label', 'Type'),
  'work.meta_stage': d(WORK, 'Project detail: stage label', 'Stage'),
  'work.meta_industry': d(WORK, 'Project detail: industry label', 'Industry'),
  'work.meta_year': d(WORK, 'Project detail: year label', 'Year'),
  'work.meta_client': d(WORK, 'Project detail: client label', 'Client'),
  'work.challenge_title': d(WORK, 'Project detail: challenge heading', 'The challenge'),
  'work.challenge_eyebrow': d(WORK, 'Project detail: challenge eyebrow', 'Problem'),
  'work.solution_title': d(WORK, 'Project detail: solution heading', 'Our approach'),
  'work.solution_eyebrow': d(WORK, 'Project detail: solution eyebrow', 'Solution'),
  'work.results_title': d(WORK, 'Project detail: results heading', 'Results'),
  'work.results_eyebrow': d(WORK, 'Project detail: results eyebrow', 'Outcome'),
  'work.technologies': d(WORK, 'Project detail: technologies label', 'Technologies'),
  'work.services': d(WORK, 'Project detail: services label', 'Services'),
  'work.cta_title': d(WORK, 'Project detail: closing heading', 'Ready to build a solution like {name}?', { vars: ['name'] }),

  'careers.experience': d(CAREERS, 'Job card: experience', 'Experience: {value}', { vars: ['value'] }),
  'careers.openings_title': d(CAREERS, 'Open positions heading (fallback)', 'Open Positions'),
  'careers.select_role': d(CAREERS, 'Open positions hint', 'Select a role to view the details and apply.'),
  'careers.all_roles': d(CAREERS, 'Department filter: all', 'All Roles'),
  'careers.open_roles': d(CAREERS, 'Role list label (screen readers)', 'Open roles'),
  'careers.exact_role': d(CAREERS, 'Pitch card heading (fallback)', 'Don’t see your exact role?'),
  'careers.pitch_button': d(CAREERS, 'Pitch card button', 'Pitch Yourself'),
  'careers.how_we_work': d(CAREERS, 'How we work label (screen readers)', 'How we work'),
  'careers.right_role': d(CAREERS, 'Application heading (fallback)', 'Don’t see the right role?'),
  'careers.step_1': d(CAREERS, 'Application instructions: step 1', 'Pick an open role, or leave it as a general application.'),
  'careers.step_2': d(CAREERS, 'Application instructions: step 2', 'Add your details, a short message and your résumé (PDF, DOC or DOCX, up to 5 MB).'),
  'careers.step_3': d(CAREERS, 'Application instructions: step 3', 'We review every application and get in touch if there’s a match.'),

  'job.all_openings': d(JOB, 'Back link', 'All openings'),

  'contact.flow_input': d(CONTACT, 'Hero visual: input label', 'Input'),
  'contact.flow_architecture': d(CONTACT, 'Hero visual: stage 1', 'Architecture'),
  'contact.flow_development': d(CONTACT, 'Hero visual: stage 2', 'Development'),
  'contact.flow_launch': d(CONTACT, 'Hero visual: stage 3', 'Launch'),
  'contact.inquiry_title': d(CONTACT, 'Form card heading (fallback)', 'Project Inquiry'),
  'contact.other_ways': d(CONTACT, 'Side column label (screen readers)', 'Other ways to reach us'),
  'contact.direct_channels': d(CONTACT, 'Contact card heading (fallback)', 'Direct channels'),
  'contact.channel_email': d(CONTACT, 'Channel label: email', 'Email'),
  'contact.channel_phone': d(CONTACT, 'Channel label: phone', 'Phone'),
  'contact.channel_whatsapp': d(CONTACT, 'Channel label: WhatsApp', 'WhatsApp'),
  'contact.channel_location': d(CONTACT, 'Channel label: location', 'Location'),
  'contact.call': d(CONTACT, 'Call button (fallback)', 'Call {phone}', { vars: ['phone'] }),
  'contact.step_1': d(CONTACT, 'What happens next: step 1', 'Your message goes straight to the Tavqen team. Every message is read by a person.'),
  'contact.step_2': d(CONTACT, 'What happens next: step 2', 'You get a reference number on screen as soon as it is sent.'),
  'contact.step_3': d(CONTACT, 'What happens next: step 3', 'We reply using the contact method you choose in the form.'),
  'contact.job_question': d(CONTACT, 'Careers prompt', 'Looking for a job?'),

  'apply.form_label': d(APPLY, 'Form label (screen readers)', 'Job application form'),
  'apply.applying_for': d(APPLY, 'Applying for label', 'Applying for'),
  'apply.resume': d(APPLY, 'Résumé label', 'Résumé'),
  'apply.choose_file': d(APPLY, 'Upload: choose file', 'Choose a file'),
  'apply.drag_here': d(APPLY, 'Upload: drag hint', 'or drag it here'),
  'apply.file_hint': d(APPLY, 'Upload: accepted files', 'PDF, DOC or DOCX · up to {max} MB', { vars: ['max'] }),
  'apply.reference': d(APPLY, 'Reference number label', 'Reference:'),
  'apply.submit': d(APPLY, 'Submit button', 'Submit application'),
  'apply.submitting': d(APPLY, 'Submit button while sending', 'Submitting…'),
  'apply.err_linkedin': d(APPLY, 'Error: LinkedIn URL', 'Enter a LinkedIn profile URL.'),
  'apply.err_cover': d(APPLY, 'Error: cover message too short', 'Tell us a little more (20+ characters).'),
  'apply.err_consent': d(APPLY, 'Error: consent missing', 'Please confirm we may process your application.'),
  'apply.err_file_type': d(APPLY, 'Error: résumé file type', 'Upload your résumé as a PDF, DOC or DOCX file.'),
  'apply.err_file_size': d(APPLY, 'Error: résumé too large', 'Résumé must be smaller than {max} MB.', { vars: ['max'] }),
  'apply.err_file_missing': d(APPLY, 'Error: résumé missing', 'Please attach your résumé.'),

  'visual.running': d(VISUALS, 'AI visual status', 'Running'),
  'visual.active': d(VISUALS, 'Backend visual status', 'Active'),

  // ---- defaults shown only when the matching page field is left empty ----
  'default.overview_eyebrow': d(DEFAULTS, 'Services overview: small label', 'Services & Capabilities'),
  'default.overview_title': d(DEFAULTS, 'Services overview: heading', 'End-to-End Solutions'),
  'default.overview_cta': d(DEFAULTS, 'Services overview: button', 'Explore All Services'),
  'default.products_eyebrow': d(DEFAULTS, 'Products section: small label', 'Our Products'),
  'default.products_title': d(DEFAULTS, 'Home products section: heading', 'Software designed to'),
  'default.products_cta': d(DEFAULTS, 'Home products section: button', 'Explore All Products'),
  'default.products_list_title': d(DEFAULTS, 'Products page list: heading', 'All products'),
  'default.products_hero_eyebrow': d(DEFAULTS, 'Products page top: small label', 'Products'),
  'default.products_hero_cta': d(DEFAULTS, 'Products page top: main button', 'Explore Products'),
  'default.products_hero_secondary': d(DEFAULTS, 'Products page top: second button', 'Contact Tavqen'),
  'default.work_eyebrow': d(DEFAULTS, 'Home work section: small label', 'Our Work'),
  'default.work_title': d(DEFAULTS, 'Home work section: heading', 'Selected work'),
  'default.work_cta': d(DEFAULTS, '“Explore our work” button', 'Explore Our Work'),
  'default.approach_eyebrow': d(DEFAULTS, 'Home approach section: small label', 'Our approach'),
  'default.faq_eyebrow': d(DEFAULTS, 'Questions section: small label', 'Questions & answers'),
  'default.faq_title': d(DEFAULTS, 'Questions section: heading', 'Frequently asked'),
  'default.services_hero_eyebrow': d(DEFAULTS, 'Services page top: small label', 'Services'),
  'default.services_hero_cta': d(DEFAULTS, 'Services page top: main button', 'Discuss Your Project'),
  'default.cta_title': d(DEFAULTS, 'Closing call to action: heading', 'Have an idea worth building?'),
  'default.cta_label': d(DEFAULTS, 'Closing call to action: button', 'Start a project'),
  'default.projects_cta_title': d(DEFAULTS, 'Our Work closing: heading', 'Your project could be next.'),
  'default.about_hero_cta': d(DEFAULTS, 'Company page top: button', 'Explore Our Story'),
  'default.contact_hero_cta': d(DEFAULTS, 'Start a Project top: main button', 'Start Project Brief'),
  'default.contact_hero_secondary': d(DEFAULTS, 'Start a Project top: call button', 'Talk to us'),
  'default.notfound_links': d(DEFAULTS, 'Page not found: links label', 'Main pages'),

  'about.accepting': d('Company', 'Logo card status when accepting projects', 'Accepting projects'),
  'products.screen_n': d(PRODUCTS, 'Screenshot caption when none is set', 'Screen {n}', { vars: ['n'] }),
  'products.pause_orbit': d(PRODUCTS, 'Hero orbit pause button (screen readers)', 'Pause orbit'),
  'products.resume_orbit': d(PRODUCTS, 'Hero orbit resume button (screen readers)', 'Resume orbit'),
  'services.pause_rotation': d(SERVICES, 'Showcase pause button (keyboard users)', 'Pause automatic service rotation'),
  'services.resume_rotation': d(SERVICES, 'Showcase resume button (keyboard users)', 'Resume automatic service rotation'),
  'services.status_active': d(SERVICES, 'Service page illustration status', 'ACTIVE'),
  'contact.flow_brand': d(CONTACT, 'Hero visual: centre label', 'TAVQEN'),
  'visual.input': d(VISUALS, 'AI visual: input node', 'Input'),
  'visual.model': d(VISUALS, 'AI visual: model node', 'Model'),
  'visual.data': d(VISUALS, 'AI visual: data node', 'Data'),
  'visual.action': d(VISUALS, 'AI visual: action node', 'Action'),
  'visual.api_gateway': d(VISUALS, 'Software visual: first layer', 'API gateway'),
  'visual.database': d(VISUALS, 'Software visual: second layer', 'Database cluster'),
  'visual.queue': d(VISUALS, 'Software visual: third layer', 'Queue & cache'),
  'inquiry.budget_1': d(INQUIRY, 'Budget choice 1', 'Under ₹50,000'),
  'inquiry.budget_2': d(INQUIRY, 'Budget choice 2', '₹50,000 – ₹2 lakh'),
  'inquiry.budget_3': d(INQUIRY, 'Budget choice 3', '₹2 lakh – ₹5 lakh'),
  'inquiry.budget_4': d(INQUIRY, 'Budget choice 4', '₹5 lakh – ₹10 lakh'),
  'inquiry.budget_5': d(INQUIRY, 'Budget choice 5', '₹10 lakh+'),
  'inquiry.budget_6': d(INQUIRY, 'Budget choice 6', 'Not sure yet'),
  'inquiry.timeline_1': d(INQUIRY, 'Timeline choice 1', 'As soon as possible'),
  'inquiry.timeline_2': d(INQUIRY, 'Timeline choice 2', '1 – 3 months'),
  'inquiry.timeline_3': d(INQUIRY, 'Timeline choice 3', '3 – 6 months'),
  'inquiry.timeline_4': d(INQUIRY, 'Timeline choice 4', '6+ months'),
  'inquiry.timeline_5': d(INQUIRY, 'Timeline choice 5', 'Flexible'),
  'home.scroll_left': d(HOME, 'Product screenshots: scroll left (screen readers)', 'Scroll {name} screenshots left', { vars: ['name'] }),
  'home.scroll_right': d(HOME, 'Product screenshots: scroll right (screen readers)', 'Scroll {name} screenshots right', { vars: ['name'] }),
  'home.select_principle': d(HOME, 'Principle selector (screen readers)', 'Select principle {n}: {title}', { vars: ['n', 'title'] }),
  'products.view_named': d(PRODUCTS, 'Orbit product link (screen readers)', 'View {name}', { vars: ['name'] }),
  'products.select_step': d(PRODUCTS, 'Principles timeline step (screen readers)', 'Select {title}', { vars: ['title'] }),
  'products.preview_named': d(PRODUCTS, 'Screenshot thumbnail (screen readers)', 'Preview {label}', { vars: ['label'] }),
  'services.show_service': d(SERVICES, 'Services overview selector (screen readers)', 'Show service {n}: {title}', { vars: ['n', 'title'] }),
} satisfies Record<string, UiTextDef>

export type UiTextKey = keyof typeof UI_TEXT
export type Translate = (key: UiTextKey, vars?: Record<string, string | number>) => string

function fill(text: string, vars?: Record<string, string | number>) {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

/** Resolve a key against CMS overrides (blank or missing -> catalogue default). */
export function resolveText(overrides: Record<string, string> | undefined, key: UiTextKey, vars?: Record<string, string | number>) {
  const custom = overrides?.[key]
  return fill(custom && custom.trim() ? custom : UI_TEXT[key].text, vars)
}

/** `t('common.start_project')` - interface text with CMS overrides applied. */
export function useUiText(): Translate {
  const { data } = useSiteSettings()
  const overrides = data?.ui_text
  return useCallback<Translate>((key, vars) => resolveText(overrides, key, vars), [overrides])
}
