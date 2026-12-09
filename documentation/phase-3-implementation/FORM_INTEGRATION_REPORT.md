# Form Integration Report

## Start a Project, inquiry form (`components/forms/InquiryForm.tsx`)

| Requirement | Implementation |
|---|---|
| Multiple services | Checkbox chips (`services` array, max 10) built from the backend `ProjectType` values |
| AI option | New `ai` = "AI solutions & automation" in backend choices, form chips, contact deep links (`?type=ai`) and the Services icon set |
| No preselection | Nothing is checked by default. A service is preselected only when the visitor arrives from a specific service link (`?type=`), which is the existing deep-link behaviour. |
| Budget | INR ranges (`Under ₹50,000` … `₹10 lakh+`, `Not sure yet`); free-text field, max 60 characters |
| Validation | Name, email, description ≥ 20 characters; at least one service for project inquiries; phone required when *Phone* is the preferred contact; URL format |
| Spam | Honeypot `website` field kept; server throttling unchanged |
| Reference | The success state shows the server reference (`INQ-…`) |
| CRM + email | Unchanged pipeline. `project_type = services[0]` keeps the CRM lead's service interest and older reports working. Email includes all selected services. |
| Server errors | Field errors map back onto the form (`project_type` errors map to the services group) |

The server (`InquirySerializer.validate`) also accepts older clients that send only `project_type`.

## Careers, application form (`components/forms/ApplicationForm.tsx`)

| Requirement | Implementation |
|---|---|
| Résumé upload | Required; PDF/DOC/DOCX; ≤ 5 MB; drag and drop or file picker; client and server validation (server-side checks unchanged) |
| Explicit consent | Unchecked checkbox, required: "I consent to Tavqen Technology storing and processing my application, including my résumé, for recruitment purposes. I can ask for it to be deleted at any time." |
| General application | "Pitch yourself" on `/careers` (no opening selected, optional role text) |
| Role application | `/careers/<slug>` fixes the opening |
| Private storage | Résumés still go to `PRIVATE_MEDIA_ROOT` (not public media); nothing changed |

## Tests

- **Vitest:**
  - validation, multi-service + AI payload (`services: ['web','ai']`, `project_type: 'web'`);
  - no default selection;
  - `?type=ai` preselects AI only;
  - server field-error mapping;
  - résumé required and type validation;
  - consent unchecked by default.
- **Django:** services validation, AI choice, legacy `project_type`, labels in the admin
  serializer, CRM boundary.
- **Playwright:** a real submission with two services (`INQ-` reference); a general application
  with résumé, the consent error shown first and then success (`APP-` reference).

Test submissions run only against the throwaway e2e database. **No test submissions were made
against the development DB.**
