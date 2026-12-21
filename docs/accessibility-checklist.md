# Accessibility checklist (WCAG 2.2 level AA)

## Built in
- Page language `fr`, one `h1` per page, a title per page, a "skip to content" link.
- Landmarks: header, navigation (labelled), main, footer.
- Every field has a linked label, hint and error (`aria-describedby`, `aria-invalid`); `autocomplete` on login and activation fields.
- Errors are announced at once (`role="alert"`), confirmations politely (`role="status"`), result counts with `aria-live`.
- Keyboard: visible focus everywhere, Escape closes menus and dialogs, native `<dialog>` traps the focus, wide tables are reachable and scrollable.
- New page: focus moves to the content and the view returns to the top.
- Colours: text 4.5:1, borders of controls 3:1, charts 3:1 (measured on Day 28), meaning never carried by colour alone (every badge and bar has a text).
- Touch: targets of 44 px on touch screens, 16 px fields (no zoom on focus).
- Motion: all animation off with "reduce motion".
- Windows high-contrast mode and printing (planning, archive, dashboard) handled in `polish.css`.

## Checked on Day 28 (fill in the date and the result)
| Check | How | Result |
|---|---|---|
| Keyboard only, the 3 roles | Tab / Shift+Tab / Enter / Escape | |
| Phone 375 px and tablet 768 px | Chrome DevTools, device toolbar | |
| Zoom 200 % and 400 % | Ctrl and + | |
| Screen reader | Windows Narrator | |
| High contrast | Windows contrast themes | |
| Lighthouse accessibility score | Chrome DevTools, "Snapshot" mode | |
| `npm run lint:a11y` | terminal | |
| `npm run audit:ui` | terminal | |