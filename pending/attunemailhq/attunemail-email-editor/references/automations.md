# Workflows

Pick a trigger, test an event workflow without sending, and review what each run produced.

[Open the current guide](https://www.attunemail.com/docs/automations)

## Choose what starts the work

[Help section](https://www.attunemail.com/docs/automations#workflow)

Open Workflows → Create workflow. Choose A customer event for an ordered sequence, A schedule or audience change for recurring campaign preparation, or A follow-up signal for an owner task and draft.

For example, use a published form submission to begin a welcome workflow. Choose the normalized event and source, set a wait or condition, and define when the customer should exit.

## Branch on one or more events

[Help section](https://www.attunemail.com/docs/automations#branch-events)

In an event workflow, select a condition step and enter the event name. Use Add event for up to four additional names. Choose Match any event or Match all events. Set each outcome to continue, exit, skip or go to a specific later step.

A condition checks the events recorded since the workflow started, at the moment the person reaches that step. Put a wait before it if you want to allow time for a purchase or another event. Check both paths after changing the step order.

## Edit an email while the workflow runs

[Help section](https://www.attunemail.com/docs/automations#edit-workflow)

In Workflows, open a customer event workflow and choose Edit workflow. Select the email step and choose Edit email. Edit the message directly or choose Edit with your AI. Select a connection, describe the change and select Copy prompt. Paste it into the connected assistant to edit just that email. Back to workflow returns you to the same step.

Choose Update workflow when the draft is ready. New arrivals follow the updated sequence. People who already joined keep their original steps and wait times. A paused workflow stays paused. A saved email alone cannot change the running sequence.

## Open the email from a recurring workflow

[Help section](https://www.attunemail.com/docs/automations#prepared-campaign)

After a workflow prepares a campaign, choose Open campaign email to go to its Message tab. To find an earlier campaign, open Runs, choose the run and select Open campaign email.

Edits to a draft apply to that campaign alone. Choose Back to workflow to change the defaults for future campaigns.

## Inspect the source and event

[Help section](https://www.attunemail.com/docs/automations#events)

Open Workflows → Event sources to check the connection. Open Workflows → Events to inspect the incoming event, source, time, properties, processing status, and resolved person. Confirm the event matches the trigger on your saved workflow.

## Run the saved workflow without sending

[Help section](https://www.attunemail.com/docs/automations#test)

Test workflow checks a saved workflow. It is unavailable while a published workflow has a pending draft or changes are unsaved. To test a new sequence before going live, save it as a separate inactive workflow. Update workflow applies changes for new arrivals and is not a test.

In a new event workflow, select Save draft or Save changes. Open Test workflow. In Dry run, choose an Event source, enter a controlled person’s email and select Run without sending. Choose View runs and open the run.

Wait steps remain scheduled. Check the executed steps, condition decision and final status. The email step can be skipped with the reason test_event. Dry runs do not count toward goals or send jobs. Test the branch you expect to continue and the branch you expect to exit.

## Choose what the workflow can do

[Help section](https://www.attunemail.com/docs/automations#enable)

Use Activate workflow when an event workflow is ready. Review the saved steps and recipient protections first. Use Pause workflow if you need to investigate the trigger, schedule, eligibility, or customer identity.

For recurring campaigns, check the recipient cap, frequency cap, and whether the workflow creates a draft, prepares recipient previews, or can deliver approved email. Open the exact campaign from its run, confirm the subject and eligible recipients, and review any first-run approval request.

For a follow-up workflow, review the opportunity in Customers → Follow-ups. Confirm the approved preparation created the intended task and draft before deciding whether to send.

## Connect an event producer

[Help section](https://www.attunemail.com/docs/automations#reference)
