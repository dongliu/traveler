# Working with binders: group travelers and report on them

This guide explains, from the point of view of someone using the system, what
a binder is for and how to use one: creating it, adding travelers to it,
configuring it, generating a comparison report, and deleting it. Every
screenshot below is from this system.

## What a binder is for

A **binder** is a named collection of travelers. It doesn't change anything
about the travelers themselves — it's a way to group related ones together so
you can see their progress side by side and generate one report that compares
them.

Anyone who can log in can see any binder by default. Only the binder's
**owner** — whoever created it — can make changes to it.

## Binder statuses

A binder moves through three statuses:

| Status | What it means |
|---|---|
| New | Just created. Travelers can still be added. |
| Active | Marked as being worked. |
| Completed | Marked as finished. |

Moving between them is manual — nothing about the travelers inside a binder
forces it from one status to another.

## Creating a binder

On the **Binders** page, click **New Binder**:

![Binders list with existing binders and progress bars, New Binder button in the top bar](images/01-binders-list.png)

Give it a title and confirm:

![New Binder form with the title filled in](images/02-binder-new-form.png)

Confirming takes you to a plain page with a link to the new binder — there's
no styling here, just click the link to open it:

![Plain confirmation page after creating a binder, showing a link to it](images/03-binder-created-page.png)

A new binder starts out empty, with status **New**:

![Newly created binder's detail page, empty work list, status new](images/04-binder-detail-empty.png)

## Adding travelers to a binder

Binders are populated from the **Travelers** list, not from the binder itself.
Select one or more travelers there and click **Add to binder**:

![Travelers list with two rows selected and the Add to binder button](images/05-travelers-list-selected.png)

Pick exactly one binder to add them to, and confirm:

![Add to binder modal, listing writable binders, one selected](images/06-add-to-binder-modal.png)

The binder's work list now shows each traveler, with its own progress:

![Binder detail page showing the two added travelers with progress bars](images/07-binder-detail-with-works.png)

A binder's own page shows its **Details** (owner, status, part numbers,
created/updated dates) alongside this work list.

## Configuration

Only the binder's owner can make these changes. From the binder's page, click
**Configuration**.

**Edit the title.** Click **Edit**, change the text, and **Update**:

![Binder Configuration page with the title in edit mode](images/08a-binder-config-title-edit.png)

**Add a part number.** Click **Add part number**, type it in, and **Confirm**:

![Binder Configuration page adding a new part number](images/08b-binder-config-add-tag.png)

It's added to the list, with its own remove button:

![Binder Configuration page with the part number added](images/08c-binder-config-tag-added.png)

**Change status.** A button for the next status is always shown: **Activate**
while New, **Complete** while Active, and **More work** (back to Active) once
Completed. Clicking it updates the binder right away:

![Binder Configuration page, status now active, showing the Complete button](images/09-binder-config-activated.png)

## Generating a report

Back on the binder's own page, select the travelers you want to compare —
individually, or all at once with **Select all** (**Select none** clears the
selection) — and click **Generate report**:

![Binder detail page with both travelers selected, ready to generate a report](images/10-binder-select-all-report.png)

The report lays the selected travelers' inputs out side by side, with
checkboxes to control which columns show, and buttons to copy, export, or
print the table:

![Traveler Report page, format controls, and a side-by-side comparison table](images/11-binder-report-page.png)

## Removing a traveler, and completing the binder

Back in **Configuration**, click the remove icon next to a traveler in the
work list, and confirm:

![Remove-work confirmation dialog, naming the traveler to remove](images/12-binder-config-remove-confirm.png)

It's struck through and the table updates immediately — click **Return** to
close the dialog:

![Remove-work dialog after confirming, the traveler struck through, table down to one row](images/13-binder-config-work-removed.png)

Removing a traveler from a binder only removes it from that binder — it
doesn't change the traveler itself.

Once the work is done, click **Complete**:

![Binder Configuration page, status now completed, showing the More work button](images/14-binder-config-completed.png)

## Deleting a binder

From the **Binders** list, an admin can select one or more binders and click
**Delete**, then confirm:

![Binders list, Delete confirmation dialog naming the binder to delete](images/15-binders-list-delete-confirm.png)

This deletes the binder itself, not the travelers that were in it.

## Quick reference

| What you want to do | Where |
|---|---|
| Create a binder | Binders → New Binder |
| Add travelers to a binder | Travelers list → select rows → Add to binder |
| See travelers' progress together | Open the binder |
| Edit the title | Configuration → Edit (owner only) |
| Add or remove a part number | Configuration → Add part number (owner only) |
| Change the binder's status | Configuration → Activate / Complete / More work (owner only) |
| Remove a traveler from a binder | Configuration → remove icon on its row (owner only) |
| Compare travelers side by side | Select the travelers → Generate report |
| Delete a binder | Binders list → select → Delete (admin only) |
