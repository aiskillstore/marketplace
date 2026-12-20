# Stage 08 - Registration

## Goal

Set up the one place where everyone registers, and check it as a guest before it opens.

A mistake here is seen by guests at once.

## When to use this stage

Use it when the title, date, time and copy are ready. It also helps when an existing page gets visits but few registrations.

## Inputs

- The approved event page text and image.
- The fact sheet.
- Chairs and total venue limit after crew.
- The registration target from stage 01.
- The registration tool. Luma, Eventbrite and Google Forms are examples. See [free-tools.md](../references/free-tools.md).

## Step 1 - Create a private draft

Create the page as private or unpublished. If you cannot use the tool yourself, give the organizer every field in order, ready to paste.

## Step 2 - Keep the form short

Ask only for what you will use.
- A contact.
- A line for founders who want to pitch.
- Anything the guest wants to ask.

Tell guests how their details will be used. Check the rules on personal data in your country.

## Step 3 - Set capacity and the waiting list

Use the [calculator](../templates/registration-calculator.md) to set one sign-up cutoff across all pages. Where standing is allowed, plan for a busy night. For a dinner or workshop, count each accepted guest, hold and live offer in full.

State the entry rule on the page and in the confirmation. Test the last registration, the first waitlist message, an expired offer and a cancellation through each listing. Check the final event ID after every redirect.

## Step 4 - Write the automatic emails

Prepare:

- The email a guest gets right after registering.
- Reminders, if the tool sends them. See stage 14.
- The email after the event. See stage 16.

## Step 5 - Add the co-host

If a co-host needs access, agree what they can change. Co-hosts edit pages too, so compare the page with the fact sheet again after every edit.

## Step 6 - Test as a guest

Open the page without logging in, on a phone and on a computer. Get approval for creating and removing a test entry and for the emails it may trigger. Register with a test address. Check the form, the confirmation email, the calendar entry, the map link and every other link. Then remove the test registration.

Log each entry path as an external material with entry set to true, uses and dated proof of the final destination and automatic response. See [manual checks](../references/commands.md#manual-checks-and-closure). Run `meetup check FOLDER --launch --json`. Resolve every issue before requesting approval. The tool reads your evidence. It cannot discover unlisted paths.

## Step 7 - Compare the page with the fact sheet

Check title, date, start and end, time zone, place, speakers, price and entry rules.

## Human approval - Registration page

The organizer approves the form, the automatic emails, co-host access and any change to a live page. Opening the page to the public belongs to stage 09.

## Done when

- The page exists and its link is in the event plan.
- The form, confirmation email and follow-up email are set.
- Registration was tested as a guest, without logging in.
- Capacity and the waiting list are set.
- The co-host has the right access.
- The page matches the fact sheet.

## Stop conditions

Do not open registration with an unconfirmed venue or date.

Do not change live settings without approval.

## Output

- The page link and its status.
- Test results, including what could not be tested.
- The texts of the automatic emails.
