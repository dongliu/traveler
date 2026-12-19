# Travelers and NCRs: how they work together

This guide explains, from the point of view of someone using the system, how a
traveler and a nonconformance report (NCR) are connected, and then walks
through working an NCR from creation to closure. It describes what you see on
screen, what each choice does, and when a traveler can be submitted. Every
screenshot below is from this system.

## The two things

- A **traveler** is the work record for a product: a set of inputs that are
  filled in as the work is done.
- An **NCR** is a nonconformance report: a record that something did not meet
  the requirement, what was decided about it, and how it was closed.

An NCR can be raised against a single input on a traveler. When it is, the
input and the NCR stay linked: the input shows the NCR, and the traveler cannot
be submitted until the NCR is closed.

An NCR cannot be linked to a traveler from the NCR form. You raise a
traveler-linked NCR only from the input it concerns, on the traveler itself.
A standalone NCR, raised from the **NCRs** pages, is never linked to a traveler.

## NCR states

An NCR moves through these states, shown as a badge next to its number:

| State | What it means |
|---|---|
| Submitted | Raised, waiting for the engineering disposition |
| Dispositioned | Engineering has recorded how the nonconformance is to be handled |
| Rejected | QA sent the disposition back to the Originator for correction |
| Approval Requested | Sent to one or more designated approvers |
| Final Approval | Approved, waiting to be closed |
| Closed | Finished |

An NCR that is not Closed is an open NCR.

## Working through a traveler

Open an active traveler. Each input is directly editable — there is no
separate step to click first to start entering a value. Beside it sits
**Initiate NCR**, for raising a nonconformance against that input instead:

![Active traveler with one input, directly editable, and an Initiate NCR button beside it](images/01-traveler-active-initiate-ncr.png)

- Type into the field (or tick a box) to enter a value. **Save** and **Reset**
  appear once you start. Save stores the value; Reset discards what you typed.
  While you're entering a value this way, **Initiate NCR** is held back on
  every other input on the traveler, so you can't start a second one at the
  same time.
- **Initiate NCR** opens the NCR form, already linked to that input. The
  traveler and the input are shown at the top of the form as fixed context and
  cannot be changed there.

### Once a value is saved

When you save a value, the input is complete. It is locked, and it shows
neither an editable field nor **Initiate NCR**. The saved value stays visible.

Saving nothing does not complete an input. A blank text field, or a single box
that is not ticked, counts as no value. Save then leaves the input exactly as
it was.

## While an NCR is open on an input

As soon as an NCR is raised against an input:

- The field is locked, and the input shows **Waiting on an open NCR**.
- You cannot raise a second NCR on the same input while one is open.
- The NCR is listed under the input, with its number and current status badge.
  Click it to open the NCR:

![Traveler input showing "Waiting on an open NCR" with the NCR's number and Submitted badge](images/05-traveler-input-waiting-on-ncr.png)

When the NCR is closed, the input's options come back, as long as the input
has no saved value. If it does have a value, it stays locked. Either way, a
link to the NCR's close report stays under the input (see "Closing an NCR",
below). Other inputs on the traveler are not affected.

## Raising an NCR

A traveler-linked NCR is opened from **Initiate NCR** on the input, as above.
A standalone NCR — one not tied to any traveler — is opened instead from
**NCRs → New NCR**. Both use the same form; the only difference is that a
traveler-linked one shows a fixed **Linked to** line naming the traveler and
input, and cannot be changed to point anywhere else:

![New NCR form opened from a traveler input, showing the fixed "Linked to" line above the CE/CS field](images/02-ncr-create-traveler-linked.png)

The form asks for the part information, a WBS Number, who the assigned CE/CS
(Cognizant Engineer / Cognizant Scientist) is — picked from the user directory,
not just typed — and the details of the nonconformance: when and how it was
discovered (incoming inspection, in-house assembly, or in-house inspection),
and a description. Files can be attached once the NCR is submitted. On submit,
you get the NCR's number right away:

![Success banner showing the new NCR's number after submitting](images/03-ncr-created-traveler-linked.png)

Whoever raised the NCR becomes its **Originator**. The Originator can later
assign a **Designate** — see "Originator Designate", below — who can act in
their place for the rest of the NCR's life.

## Engineering disposition

While an NCR is **Submitted**, only the assigned CE/CS can open its
disposition page and record it. Anyone else sees a read-only summary instead.
The CE/CS chooses a parts disposition — Rework, Repair, Return to Vendor,
Scrap, or Use-As-Is — and, for Rework or Repair, must also give step-by-step
instructions. They can add any number of optional preventive actions:

![Disposition form filled in: Use-As-Is chosen, one preventive action added](images/06-ncr-disposition-form.png)

Submitting moves the NCR to **Dispositioned** and notifies QA Staff that it's
ready for concurrence.

## QA concurrence

Once an NCR is Dispositioned, a member of QA Staff opens its concurrence page.
From there they either:

- **Concur with no additional approvers**, which sends the NCR straight to
  **Final Approval**; or
- Add one or more approvers first (picked from the user directory), which
  sends the NCR to **Approval Requested** and emails each of them a link; or
- **Reject with comments**, which requires a comment explaining what needs to
  be corrected and sends the NCR back to **Rejected**, instead of forward.

With no approvers added, the page explains what each button will do:

![QA Concurrence page with no approvers added, help text explaining Concur moves straight to Final Approval](images/07-ncr-concurrence-no-approvers.png)

To reject instead, a comment is required before the **Reject with Comments**
button is enabled:

![Concurrence page with a rejection comment filled in, Reject with Comments enabled](images/11-ncr-concurrence-reject-filled.png)

To designate approvers instead of concurring outright, type a name, pick it
from the suggestions, and click **Add** for each one before clicking
**Concur**:

![Concurrence page with one approver added to the table, about to click Concur](images/14-ncr-concurrence-approver-added.png)

## Approvals

Once QA designates one or more approvers, the NCR moves to **Approval
Requested** and each approver is emailed a link. The NCR's own page shows
every approver's status, and — while the NCR is in this state — QA can still
add or remove approvers from the same table:

![NCR detail page, Approval Requested, one approver listed as Pending, with Manage Approvers below](images/15-ncr-approval-requested-detail.png)

Each approver who is still Pending sees their own **Approve** / **Return for
Comment** choice. Returning for comment requires a comment:

![Approver's decision section, Return for Comment, with a required comment filled in](images/16-ncr-return-for-comment-filled.png)

- **Approve** records that approver's decision. Once every designated
  approver for the current round has approved, the NCR moves on its own to
  **Final Approval** and an issuance email goes out.
- **Return for Comment** stops the round immediately: the NCR goes straight
  back to **Dispositioned**, whatever the other approvers' decisions were.
  The returning approver's comment is kept on their row for reference:

![NCR back at Dispositioned after a return for comment, the approver's row showing "Returned for Comment" and their comment](images/17-ncr-dispositioned-after-return.png)

From Dispositioned, QA has the same choices as the first time: concur with no
approvers, designate a fresh set of approvers, or reject. Designating
approvers again starts a new **round** — every approver in a new round has to
submit a fresh decision; nothing from an earlier round carries over. Each
round is counted and labelled on the NCR's **Event Timeline**, so you can see
exactly which round a given decision or return belongs to:

![Event Timeline expanded, showing Round 1 and Round 2 entries for the same NCR](images/18-ncr-event-timeline-rounds.png)

Once every approver in the current round approves, the NCR reaches **Final
Approval**:

![NCR detail page at Final Approval, the approver's row showing Approved](images/19-ncr-final-approval-detail.png)

## Resubmitting after a QA rejection

When QA rejects a disposition, the NCR moves to **Rejected** and shows QA's
comment. From here, only the Originator or their Designate can act — a new
**Resubmit** button takes them to a page where they can correct the NCR
(everything the creation form asks for, except the CE/CS, which cannot be
changed here):

![NCR detail page, Rejected, showing QA's rejection comment and the Resubmit button](images/12-ncr-rejected-detail.png)

The rejection comment is shown again at the top of the resubmit form for
context, with every other field already filled in with the NCR's current
values:

![Resubmit form, pre-filled, with the QA rejection comment shown at the top](images/13-ncr-resubmit-form.png)

Resubmitting moves the NCR back to **Submitted** and re-notifies the same
CE/CS — the engineering disposition and QA concurrence cycle starts over from
the top.

## Preventive Actions

Any preventive actions recorded with the disposition appear on the NCR, each
with its own status (Open, In Progress, Overdue, or Completed) and owner. A
member of QA Staff assigns (or reassigns) an owner, with a target completion
date:

![Preventive action's Assign Owner form filled in, with an owner, email, and target date](images/20-ncr-pa-assign-owner-filled.png)

Once assigned, that owner — or QA Staff, who can also close it outright — can
update its status and add a comment. A completed one shows its comment and
stays visible on the NCR going forward:

![Preventive action now showing status Completed, its owner, and a comment](images/21-ncr-pa-completed.png)

## Originator Designate

The Originator can hand off the rest of an NCR's lifecycle to someone else —
the Designate — at any point before it's Closed. On the NCR's own page, next
to **Designate**, the Originator clicks **Assign** (or **Change**, if one is
already set), picks a person, and saves:

![NCR detail page, Designate Name field filled in with a name picked from the directory, about to Save](images/04-ncr-designate-assign.png)

From then on, anywhere the Originator could act — resubmitting after a
rejection, or closing the NCR — the Designate can act instead. The Originator
can remove the Designate the same way, at any time before the NCR is Closed.

## Closing an NCR

Once an NCR reaches **Final Approval**, only the Originator or their Designate
can close it. They confirm that the disposition has actually been carried out:

![Close NCR form for a standalone NCR, the verification checkbox checked, no traveler sign-off section](images/22-ncr-close-standalone-filled.png)

### Closing an NCR that is linked to a traveler

When the NCR is linked to a traveler, the closing form adds a second,
**required** confirmation: an electronic sign-off that the associated
traveler step has been (or will be) signed off. The NCR cannot be closed
without it:

![Close NCR form for a traveler-linked NCR, both the verification and traveler sign-off checkboxes checked](images/08-ncr-close-traveler-signoff.png)

Either way, closing sends a final distribution email to everyone involved —
the Originator, Designate, CE/CS, QA Staff, any approvers, and any preventive
action owners — and the NCR's page records who closed it and when:

![Closed NCR detail page, showing the Closure section with who closed it and the date](images/23-ncr-closed-detail.png)

If the NCR was linked to a traveler, closing it also creates a close report: a
PDF with the NCR's details, its disposition, its approvals, and its history of
events. The report is attached to the input the NCR was raised against, next
to the NCR's link (now showing Closed). Anyone who can see the traveler can
open it from there. A later change to the NCR does not change a report that
has already been made:

![Traveler input showing the Closed NCR badge and a link to its close report PDF](images/09-traveler-input-closure-report.png)

## The NCR Dashboard

**NCRs**, in the main navigation, opens a dashboard of every NCR you have
access to. Status "cards" across the top double as quick filters, alongside a
filter bar for part number, supplier, disposition, and a discovery date range:

![NCR Dashboard: status-count cards, a filter bar, and a table of NCRs, two flagged Escalation Needed](images/24-ncr-dashboard.png)

The table shows each NCR's number, part, supplier, status, CE/CS, Originator,
and **Days** — how long it's been open since discovery. Once an NCR has been
open 30 days or more and is not yet Closed, its row is highlighted and flagged
**Escalation Needed**. An admin can select rows here to delete them outright.

## Submitting a traveler for completion

**Submit for completion** is available only when both of these are true:

1. Every NCR linked to the traveler is Closed.
2. Every input on the traveler has a value.

While either is not true, the button is disabled. Below it, the traveler says
how many reasons are holding the submission back. Open **show details** to see
them:

- An input with open NCRs is listed once, with each of its NCRs and a link to it.
- An input with no value and no open NCR is listed once, as having no value yet.
- An open NCR that is not tied to any input is listed on its own.

The reasons are collapsed by default, so a long list does not fill the page.
Each input has only one reason, whatever the number of NCRs against it.

The button applies to everyone. No role can submit a traveler while one of
these conditions is not met. If an input is being edited and not yet saved, the
button is also disabled until it is saved or reset.

When the last reason is cleared, the button becomes available on its own, without
a reload.

## Live updates

You do not need to reload the page to see changes made by others.

- An open active traveler checks its inputs and NCRs every 30 seconds. A
  changed NCR status, a value saved elsewhere, or a newly closed NCR shows up
  within that time, and the submit button is updated with it.
- An open NCR page checks itself every 30 seconds in the same way.
- Typing is never lost. If you are in the middle of entering a value or have a
  dialog open, the page waits until you finish before it updates that part.
- Checking pauses while the browser tab is in the background, and resumes when
  you come back to it.
- A traveler that is no longer active stops refreshing, and its input options are
  removed.

## Traveler statuses that matter here

- **Active**: work is being done. Inputs can be entered, and NCRs can be raised.
- **Submitted for completion**: the traveler has been sent for review. Its inputs
  are no longer open for NCRs.
- **Completed** and **archived**: the traveler is no longer being worked. NCRs
  cannot be raised against it.

A traveler that is sent back for more work becomes active again. It is checked
again the next time it is submitted.

## Quick reference

| What you see | What it means | What to do |
|---|---|---|
| A directly editable field, with Initiate NCR beside it | Nothing has been entered yet | Type (or tick) to enter a value, or Initiate NCR to raise an NCR instead |
| The field is editable, with Save and Reset showing | You're entering a value | Save, or Reset to discard it |
| Input is locked, no options | A value has been saved | Nothing; the input is complete |
| Waiting on an open NCR, no options | An NCR is open on the input | Open the NCR and carry it through to Closed |
| Submit for completion disabled, reasons collapsed | Something is still open or empty | Open show details and deal with each reason |
| Submit for completion enabled | Every NCR is Closed and every input has a value | Submit |
| Close report under an input | The NCR was closed | Open it for the full record |
| NCR Submitted | Waiting for the assigned CE/CS | CE/CS opens the disposition page |
| NCR Dispositioned | Waiting for QA concurrence | QA Staff concurs (with or without approvers) or rejects |
| NCR Rejected | QA sent it back with comments | Originator or Designate resubmits |
| NCR Approval Requested | Waiting on one or more approvers | Each approver approves or returns for comment |
| NCR Final Approval | Approved, ready to close | Originator or Designate closes it |
| NCR Closed | Finished | Nothing; review its record from the NCR or the Dashboard |
