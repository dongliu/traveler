# Working a traveler: create, fill in, submit, and complete

This guide explains, for someone using the system, how a traveler — the work
record for a product — goes from being created out of a released template to
being a finished, completed record: creating it, starting work, filling it
in, submitting it for completion, how that review works, what happens once
it's done, and how to archive or restore one. Every screenshot below is from
this system, so what you see here is what you'll see on screen.

Raising a nonconformance report (NCR) against one of a traveler's inputs is
its own topic, covered in full in
[Travelers and NCRs: how they work together](traveler-ncr-integration.md).
This guide only covers it briefly, where it comes up.

## Traveler statuses

A traveler moves through five statuses:

| Status | What it means |
|---|---|
| Initialized | Just created from a released template. Not yet open for work. |
| Active | Work is being done: inputs can be filled in, and NCRs can be raised against them. |
| Submitted for completion | Sent for review. Inputs are locked, and no new NCRs can be raised. |
| Completed | The review approved it. Nothing left to do but print it. |
| Archived | Put aside. Only an admin can bring it back. |

## Creating a traveler

On the **Released Templates** page, select one or more released templates
and click **Travel** to create a traveler from each:

![Released Templates list, one row selected, with the Travel button](images/01-released-templates-selected.png)

Confirm the list of templates you're about to create travelers from:

![Confirmation dialog listing the template a traveler will be created from](images/02-travel-confirm-modal.png)

Each new traveler shows up on the **Travelers** page, starting out
**Initialized**:

![Travelers list with the new traveler, status initialized](images/03-travelers-list-initialized.png)

Note the **Pulled by** column: it's the person who originally created the
template the traveler was started from — not necessarily the same person as
the traveler's **Owner**. That distinction matters later, for who reviews the
traveler once it's submitted for completion.

## Starting work

Open the traveler. Nothing can be entered yet — the only thing to do is
**Start to work**:

![Traveler page, status initialized, showing only the Start to work button](images/04-traveler-initialized-start-to-work.png)

Once you click it, the traveler becomes **Active**, and every input is ready
to be filled in:

![Traveler page, status active, each input offering a direct field and Initiate NCR](images/05-traveler-active-inputs.png)

## Filling in the traveler

There's no separate step to begin entering a value — every input is directly
editable. Start typing (or, for a checkbox, click it), and **Save** and
**Reset** appear:

![An input being typed into, with Save and Reset buttons showing](images/06-input-editing-save-reset.png)

While you're in the middle of entering one input, **Initiate NCR** is held
back on every other input, so you don't lose track of what you're doing.
**Save** stores the value and locks the input — it shows neither a field to
edit nor Initiate NCR any more:

![The input after Save, now locked and showing its saved value and history](images/07-input-saved-locked.png)

Do this for every input. Once all of them have a value (and none has an open
NCR against it), **Submit for completion** becomes available on its own,
without reloading the page:

![All inputs complete, Submit for completion now enabled](images/08-all-inputs-complete-submit-enabled.png)

If instead there's a nonconformance against an input, **Initiate NCR** opens
the NCR form for it — see
[Travelers and NCRs](traveler-ncr-integration.md) for exactly how that
locks the input and what happens while the NCR is open.

The **Notify** box at the bottom of the page emails a coworker to say their
input is needed — separate from the review process described below.

### Updating the traveler's own details

**Configuration**, on the traveler page, lets you edit the title and
description, and add or remove serial numbers and part numbers — useful once
you know specifics that weren't known when the traveler was created.

## Submitting for completion

Click **Submit for completion**. The traveler moves to **Submitted for
completion**, and a **Reviews** section appears:

![Traveler page, status submitted, with the Reviews section and no editable inputs](images/09-traveler-submitted-for-completion.png)

## The review

**The reviewer is chosen automatically: it's whoever created the template
the traveler was started from** (the "Pulled by" person noted earlier) —
not someone the traveler's owner picks. An admin can submit a decision on
that reviewer's behalf, choosing them from a list:

![Submit review on behalf of reviewer panel, as an admin sees it, with the reviewer pre-selected](images/10-admin-review-on-behalf-panel.png)

If you are the reviewer, you'll see **Submit new review** on the traveler
page instead, with Approve/Reject and a comment box:

![Submit new review panel, as the reviewer sees it](images/11-reviewer-submit-review-panel.png)

Choose **Approve** or **Reject**, add a comment, and submit:

![Approve completion selected, with a comment filled in, ready to submit](images/12-reviewer-approve-filled.png)

- **Approve** completes the traveler right away — there is no separate
  "complete" step to click afterward:

  ![Traveler page, status completed, with "The traveler was completed" and a Create PDF button](images/13-traveler-completed.png)

- **Reject** sends the traveler back to **Active**. Values already entered
  stay saved, but are unlocked again so they can be changed; submitting again
  sends it to the same reviewer for a fresh decision.

## Once it's completed

**Create PDF** opens a print view that adds, automatically, the traveler's
full approval history and every NCR ever raised against its inputs,
alongside its own content:

![Print view of a completed traveler, showing the Approvals table and the Nonconformance Reports section](images/14-traveler-print-page.png)

## Archiving and restoring

From the **Travelers** list, an admin can select a traveler (any status
except mid-review) and **Archive** it, after confirming:

![Archive confirmation dialog for a selected traveler](images/15-archive-confirm-modal.png)

Once confirmed, each selected traveler is marked done in the dialog:

![Archive confirmation dialog after confirming, showing a checkmark](images/16-travelers-list-archived-tab.png)

An archived traveler's own page offers **Unarchive** (admin only):

![Traveler view page, status archived, with Create PDF and Unarchive buttons](images/17-traveler-archived-unarchive-button.png)

**Unarchive** restores it to exactly the status it held right before it was
archived — here, back to **Completed**:

![Traveler page after Unarchive, status restored to completed](images/18-traveler-unarchived-restored.png)

## Sharing a traveler

The traveler's owner can give a specific coworker read or write access, from
the share icon next to it on the Travelers list:

![Shared user list for a traveler, empty](images/19-traveler-share-page-empty.png)

Type a name, pick the matching person, and choose their access:

![Shared user list after adding a coworker with write access](images/20-traveler-share-page-added.png)

## Quick reference

| What you want to do | Where |
|---|---|
| Create a traveler from a released template | Released Templates → select → Travel |
| Start working on it | Open the traveler → Start to work |
| Enter a value | Type (or tick) directly in the input, then Save |
| Raise a nonconformance against an input | Initiate NCR, next to that input |
| Ask a coworker for help | Notify, on the traveler page |
| Edit the title, description, serial numbers, or part numbers | Configuration, on the traveler page |
| Send it for completion | Submit for completion (enabled once every input has a value and no NCR is open) |
| Record your review | Submit new review, on the traveler page — the template's original creator only |
| Submit for a reviewer who can't | Admin, from the traveler page |
| See the approvals and NCR history once it's done | Create PDF, on the traveler |
| Put a traveler aside | Archive, from the Travelers list (admin only) |
| Bring an archived traveler back | Unarchive, on the traveler's view page (admin only) |
| Share a traveler with a coworker | The share icon, from the Travelers list (owner only) |
