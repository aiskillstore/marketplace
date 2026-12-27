# Build forms and landing pages

Create a signup form or landing page, capture permission, and test the published experience.

[Open the current guide](https://www.attunemail.com/docs/forms)

## Outcome, prerequisites, and ownership

[Help section](https://www.attunemail.com/docs/forms#outcome-prerequisites)

Start with one offer, one audience, clear consent wording, and an email address you control. In Customers → Signup forms, create a form to collect signups on its own or embed it in a landing page.

Plan to verify the published experience, the saved person and audience membership, and the resulting workflow run if you connect a welcome workflow.

## Design the acquisition path as one system

[Help section](https://www.attunemail.com/docs/forms#forms-architecture)

The signup form controls the fields, consent language, and destination audience. The landing page provides context and embeds the managed signup form. The form can also be shared on its own.

A submission can add or update a person and produce a recorded event. Check that event in Workflows → Events before using it as the trigger or goal for a workflow.

| Layer | Owns | Verification |
| --- | --- | --- |
| Form | Fields, validation, consent, audience, welcome handoff | Controlled submission and customer evidence |
| Landing page | Campaign message, layout, variant, public URL | Responsive preview and published snapshot |
| Journey | Confirmation, welcome actions, waits, and goal exits | Enrollment timeline and suppression outcome |
| Operations | Traffic, monitoring, versioning, unpublish, and incident response | Launch checklist and owner |

## Build a focused form

[Help section](https://www.attunemail.com/docs/forms#build-form)

Open Customers → Signup forms → Create signup form. Choose the destination audience and set the fields and consent language. For a newsletter, start with email and the permission information you need.

Select Save draft while editing. When the canvas is ready, choose Publish form, or Publish changes for a live form. Open the published form from its details and test it with a controlled email address. Check the Submissions list, the person’s recorded consent, and the intended audience.

1. **Choose the audience** Confirm the destination before publishing.
2. **Review the fields** Confirm the email field and disclosure, then check the validation and success state.
3. **Check a live submission** Open the public form and confirm the submission, person, and audience membership in the workspace.
4. **Check the welcome workflow** If connected, inspect the received event and the run for the same person.

## Capture consent that can be explained later

[Help section](https://www.attunemail.com/docs/forms#consent)

Explain what you will send and capture consent explicitly using the form’s consent controls. Submit with a controlled address and confirm the permission evidence on the saved person.

For a welcome workflow, check the recorded permission and sending eligibility before relying on the form event to start email delivery.

**Behavior and permission remain separate** A form event can qualify a journey while consent or suppression prevents a send. Preserve both facts instead of rewriting one to imply the other.

## Publish a focused landing page

[Help section](https://www.attunemail.com/docs/forms#landing-pages)

Open Customers → Landing pages → Create landing page. Add your offer and connect the Managed signup form. Choose Save draft to preserve edits, then use Save & publish or Publish changes when the page is ready.

In Public page, choose Open or Copy URL and test in a separate browser session. Submit using a controlled email address, then verify the person and consent, audience membership, and workflow run if configured. Saved draft edits leave the published page and form in place until you publish changes.

- Check the public page and its managed form at desktop and mobile sizes.
- Use the published URL to test validation, submission, and the success message.
- Use Unpublish on the landing page to take it offline. Review the standalone form separately.

## Use variants and read conversion estimates

[Help section](https://www.attunemail.com/docs/forms#experiments)

If you use A/B variants, change one element at a time and keep the form and conversion definition consistent. Use preview to check each variant’s copy, form, and layout before directing traffic to the page.

Estimated views use a 1% sample of loads. Review the tracked signups or submissions alongside the estimate. When Conversion estimate shows Not yet, wait for view data before comparing rates.

## Plan custom domains without blocking launch

[Help section](https://www.attunemail.com/docs/forms#custom-domains)

Hosted forms and landing pages publish on AttuneMail-managed URLs. Copy and test the exact URL before sharing it. Contact AttuneMail support about branded hostname options before editing DNS.

Manage sending-domain records separately in Settings → Email sending.

**Check the published URL** Open the public URL outside your signed-in workspace to confirm visitors can load the experience.

## Operate, measure, and hand off

[Help section](https://www.attunemail.com/docs/forms#operations-handoff)

To stop collection while retaining history, open a published form and choose More → Unpublish. The saved draft and submissions remain available in the workspace. For a published landing page, use Unpublish in Public page. Check both public URLs if you intend to take both experiences offline.

Review submissions and the welcome run before sharing a published page more widely. Use Estimated views, Submissions or signups, and Conversion estimate together. If the estimate shows Not yet, saved submissions still provide a count of validated responses.
