# Draft forms: create, update, review, and release

This guide explains, for someone using the system, how a form (template)
goes from a new draft to a released, usable template: creating and updating
a draft, submitting it for review, how a reviewer submits their review, and
how release — and later revision — actually works today. Every screenshot
below is from this system, so what you see here is what you'll see on
screen.

## Form statuses

A form moves through three statuses:

| Status | What it means |
|---|---|
| Draft | Editable. Not yet ready to be used. |
| Submitted for review | Sent to reviewers. No longer editable until it comes back. |
| Approved and released | A released version now exists and can be used to create travelers. |

Only a *released* form can be used to create a traveler — a draft, however
finished it looks, cannot.

## Creating a draft form

On the **Templates** page, **New template** starts a blank draft:

![Templates list with the New template button](images/01-forms-list-new-button.png)

Give it a title, a document number, and a part number:

![New template page with title, document number, and part number fields](images/02-new-form-page.png)

You can also start a draft by **cloning** an existing form — your own or
anyone else's, draft or released — from the **Clone** button next to **New
template** (see the first screenshot above). Cloning copies the content and
tags into a brand-new draft that you own, with a title and document number
you choose; it does not carry over any review history, and it does not
change the original form at all.

## Editing a draft

Saving takes you straight to the template builder, where you add and arrange
the content of your draft:

![Empty template builder showing the status, document number, version, and the Operations / Basic inputs / Adjust location / Save / Reset numbering / Submit for review buttons](images/03-builder-empty.png)

**Anyone can edit any draft** — editing and submitting a draft for review is
not limited to the person who created it.

What you can add to a template today, from the **Basic inputs** menu:

![Basic inputs menu open, showing Checkbox, Text, and Upload file](images/04-builder-basic-inputs-menu.png)

- **Checkbox** and **Text** from Basic inputs, plus **Upload file**.
- **Section** and **Instructions** (a rich-text block that supports
  formulas, links, images, and tables) from the **Operations** menu.

Once components are placed, you can edit, duplicate, or remove any of them,
and use **Adjust location** to drag them into a different order. **Reset
numbering** regenerates section numbers. **Save** stores your changes:

![Template builder with a Text input and a Checkbox placed in it](images/05-builder-with-components.png)

If you want to see how the saved template actually looks, it is shown
automatically to anyone who cannot edit it, or whose access to it doesn't
allow editing right now.

When the draft is ready, **Submit for review** sends it on; the form becomes
read-only from this point and stays that way until the review finishes one
way or the other.

## Adding reviewers (for the form's owner)

Once a form has been submitted for review, its owner goes to the form's
reviewer list page to add reviewers, picked from the organization's user
directory by typing a name. For this process, **QA, L3 CAM, and ESH
reviewers are required**:

![Reviewer list page, empty, with the name field and Request review button](images/07-review-page-empty.png)

Type a name and pick the matching person from the suggestions:

![Typing a reviewer's name, with a matching suggestion shown below the field](images/08-review-page-typeahead.png)

A few things worth knowing:

- Anyone in the directory can be added as a reviewer — there's no separate
  "reviewer" permission a person needs to be given first.
- If the person you add has never logged into the system before, they're
  set up automatically so they can receive the review request and act on it.
- Each reviewer gets an email with a direct link to the form.

Once added, the reviewer appears in the list with their request time and
"not reported" as their latest result:

![Reviewer added to the list, status "not reported"](images/09-review-page-reviewer-added.png)

The owner can remove a reviewer who hasn't submitted a decision yet. If
everyone else who's still on the list has already approved, removing the
last outstanding reviewer finishes the review right then — see "Release"
below.

## Submitting a review (for reviewers)

If you've been added as a reviewer, open the form while it's submitted for
review and open **Submit new review** — you'll see Approve/Reject and a
comment box:

![Submit new review panel with Approve/Reject radio buttons and a comment box, as the reviewer sees it](images/10-reviewer-submit-review-panel.png)

Choose **Approve** or **Reject**, add a comment, and submit:

![Approve selected, with a comment filled in, ready to submit](images/11-reviewer-approve-filled.png)

- **Reject** sends the form straight back to draft. It also clears the
  entire reviewer list — not just your own entry — so once the owner fixes
  the draft, they'll need to submit it for review and add reviewers again
  from scratch. The owner is emailed your comment.
- **Approve** records your decision. If every reviewer who was asked has now
  approved, your approval is what finishes the review and releases the
  form — see "Release" below.

If a reviewer is unable to submit their own decision, an admin can submit a
review on their behalf, choosing that reviewer from a list and recording
Approve or Reject with a comment just as the reviewer would have.

A decision is tied to the version of the form it was made against. If the
form is sent back to draft and resubmitted, reviewers are asked fresh — an
old decision doesn't carry over.

## Release

**Release now happens automatically** the moment the last required reviewer
approves — there is no separate "Release" step to click afterward. As soon
as that last approval is submitted, the status changes straight to
"approved and released":

![Form status now reads "approved and released", with the message "All reviewers has approved, the template was released"](images/12-form-released-notice.png)

The same is true if removing a reviewer is what completes the approval:
that finishes the release too. The owner and the approving reviewer both get
an email confirming it.

## The released form, and revising it

The released form has its own page, reached from **Released Templates**.
Here, an admin can email someone about the template, and start a revision:

![Released form page: status "released", a Notify box, and a Start a revision button](images/13-released-form-page.png)

**Start a revision** (admin only) sends the form back to an editable draft,
bumps its version, and clears any leftover reviewer list from before:

![Draft back to status "draft", version incremented to 2, after Start a revision](images/14-draft-back-after-revision.png)

From there, the draft goes through the same cycle as any other draft: edit,
submit for review, and (once approved) release — producing the next
version.

## Quick reference

| What you want to do | Where |
|---|---|
| Start a new template | Templates page → New template |
| Start a new template from an existing one | Clone, from the Templates or Released Templates list |
| Edit a template's content | Open it in the template builder, while it's a draft |
| Send a draft for review | Submit for review |
| Add or remove reviewers | The form's reviewer list page (owner only) |
| Record your review | Submit new review, on the form's page |
| Submit for a reviewer who can't | Admin, from the form's page |
| See what happens once everyone approves | Nothing — it releases automatically |
| Update an already-released form | Start a revision, on the released form's page (admin only) |
