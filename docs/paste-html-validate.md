# Paste HTML into the form builder, and validate as you go

The form builder can take a segment of HTML copied from a generator that follows
traveler convention. Three admin-only tools work together to make that safe:
**Paste HTML**, **Fix unique names**, and a live **Preview and Validate** panel.

---

## Who sees these tools, and when

- **Admin users only.** On a draft form's builder page, admins see three extra
  controls — **Paste HTML**, **Fix unique names**, and **Show preview and
  validation** — alongside the usual **Save**, **Import**, and **Save as**. A
  non-admin account with write access to the form sees and uses everything else
  exactly as before; these three are simply not there.
- **Draft forms only.** All three only appear while the form is in draft status
  (before it's submitted for review). Once a form has left draft, the page goes
  back to its existing, single-column read-only rendering.
- **Nothing here requires saving first.** Every check runs against whatever is
  currently on screen in the builder — including edits you haven't saved yet —
  never against a copy read back from the server.

---

## Paste HTML

Use this to bring in a chunk of HTML instead of rebuilding it field-by-field.

1. Click **Paste HTML**.
2. Paste your HTML segment into the text box on the left of the dialog, then
   click **Validate**.
3. The right side of the dialog shows a live, rendered preview of what you
   pasted — not just a description of it — with each part marked as either
   usable or flagged. A flagged part shows its reason right below it, in the
   same red text the builder already uses for other validation errors.
4. Review the findings, then either:
   - **Insert** — adds the checked content (with anything unsafe already
     stripped out) to the end of the form, or
   - **Cancel** — discards the paste entirely; nothing is added, and the form is
     left unchanged.

Nothing from the pasted segment ever becomes part of the form until you click
**Insert**.

### What gets flagged, and why

| What you'll see                                                                                                                                                                         | What it means                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _"This part could run code in the browser, so it was removed and will not be inserted."_                                                                                                | The segment contained something active — a `<script>` block, an embedded clickable/active element, an event-handler attribute — and it was stripped out before anything else happened. It never reaches the form, inserted or not. |
| _"This looks like a plain input field, but it isn't wrapped the way the builder's controls need to be, so it won't display or save traveler data correctly."_                           | A bare `<input>` (or similar) with none of the surrounding structure the builder's own controls use. It can still be inserted, but it won't work correctly as a traveler field until you rebuild it with the toolbar.              |
| _"This field's name is already used by another field in the form, so the server will reject saving until one of them is renamed."_                                                      | The pasted field's `name` collides with a field already in the form — including one you added or edited earlier in this same session but haven't saved yet.                                                                        |
| _"This field's key is already used by another field in the form (even though their names are different), so the server will reject saving until one of them is given a different key."_ | A deeper collision than the one above: the internal key matches another field's even though the visible names don't.                                                                                                               |
| _"These radio buttons share a name but disagree on their key, so the server will reject saving until they are made consistent."_                                                        | Two radio buttons that are supposed to be one group (same name) don't actually agree on their internal key.                                                                                                                        |

A part with nothing wrong with it is shown as usable, with no message —
confirmation that it checked out cleanly, not just silence.

Flagging is advisory, not a hard block: you can still **Insert** a paste even if
something was flagged (other than the always-stripped unsafe content). That's
deliberate — it lets you accept content now and fix it afterward with **Fix
unique names** or by hand, rather than losing the rest of a large paste over one
bad field.

---

## Fix unique names

Every field that's supposed to capture traveler data needs its own unique name.
Pasted content can arrive with no name at all, or — since it may have been
copied from elsewhere, including from this very form — with a name that turns
out to collide with one already in use.

Click **Fix unique names** at any time while editing a draft form. It does two
things in one pass:

- **Fills in any missing name**, anywhere in the form, not just in a pasted
  section — manually-built or imported content can be missing a name too.
- **Regenerates every name within the section you most recently pasted and
  inserted**, even if those fields already had names. A name arriving with
  pasted content can't be trusted to still be unique just because it's present —
  it might be the very thing Paste HTML flagged and you chose to insert anyway.

Outside of that one most-recently-pasted section, an existing name is never
touched, and the tool never generates a name that collides with one already in
the form. A field's key (`data-userkey`) is never changed by this action — only
names are.

If you run it again right away with nothing missing and nothing new pasted since
the last run, it tells you nothing needed fixing and makes no changes.

> **Tip:** Run **Fix unique names** once after each paste you want checked. If
> you paste a second time before running it, only the most recent paste gets its
> names force-regenerated — an earlier, still-unfixed paste isn't swept up by a
> later run.

---

## Preview and Validate (the live panel)

By default, the builder gives the editing area the full width of the page —
nothing about this feature is in the way until you ask for it.

1. Click **Show preview and validation** (next to Save, at the bottom of the
   page).
2. The page splits side by side: the editing area on the left shrinks, and a
   titled panel, "Preview and Validate," appears on the right showing how the
   form will actually look and behave as a traveler — with the same kind of
   inline findings Paste HTML uses, called out directly under the fields they
   apply to.
3. Click the same button again (now labeled **Hide preview and validation**) to
   return to the full-width, builder-only layout.

The panel always reflects whatever is currently in the builder — including edits
you haven't saved — and updates automatically as you edit, paste, fix names,
remove or duplicate a control, or reorder fields. You never have to manually
refresh it.

### Where it matters most: a rejected Save

Every save is checked by the server for the same problems described above
(duplicate names, duplicate keys, inconsistent radio groups). If **Save** is
rejected, the form was never written — there's no newly-saved copy to go look at
— so the only place to see exactly what's wrong is the content still sitting,
unsaved, in the builder. That's exactly what this panel already shows.

For that reason, a rejected Save turns the page side by side and opens the panel
**automatically**, even if you had it hidden, and refreshes it with precisely
the content that was just rejected — no extra clicks needed to find out what
went wrong.

---

## Quick reference

| Tool               | Button                                 | What it needs                      | When it's available    |
| ------------------ | -------------------------------------- | ---------------------------------- | ---------------------- |
| Paste and validate | **Paste HTML**                         | A pasted HTML segment              | Draft form, admin only |
| Fix names          | **Fix unique names**                   | Nothing — scans the whole form     | Draft form, admin only |
| Live preview       | **Show / Hide preview and validation** | Nothing — reflects current content | Draft form, admin only |
