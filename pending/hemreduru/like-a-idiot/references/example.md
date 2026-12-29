# Worked example · moving a booking

This fictional test fixture illustrates how the verdict changes with the evidence.

**Job** · A receptionist moves Lee's Friday visit to Monday and wants Lee informed once. The existing deposit must stay attached.

## One screenshot

**Needs verification.** The form shows “Update” and “Save & send” at equal weight. No text explains whether “Update” contacts Lee. This is a risk for checks 05 and 16. The image alone cannot establish what either action does. Gates 01–08 remain unverified.

**Next trial** · Give a receptionist the goal in a test workspace with a fake outbox. Before the final click, ask what Lee will receive. Check the appointment, deposit and outbox after the action.

## After a staged trial

**Hold.** In this example the participant chose “Update,” expecting Lee to be informed. The fixture shows a Monday appointment, the same deposit and zero messages.

| Check | Evidence and consequence | Smallest fix | Retest |
| --- | --- | --- | --- |
| 03, 05, 19 | “Update” silently saved the date. Lee may arrive on Friday. | Label the choices “Save and notify Lee” and “Save without notifying.” Make the usual choice visually primary. | A fresh participant predicts the effect, completes the task unaided and generates exactly one notice. The other choice generates none. |
| 06, 45 | The participant missed the only confirmation while answering a call and could not tell whether a notice went out. | Keep “Monday · Lee hasn't been notified” beside the booking with a way to send the notice. Show delivery status only when confirmed. | Cover the notification, reopen the booking and verify that the participant can tell what happened without sending again. |

**Unverified** · Gates 01, 02, 04, 07 and 08. Check that the deposit still belongs to this booking on both paths. The mock outbox cannot prove delivery to an actual customer.
