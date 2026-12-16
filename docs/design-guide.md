# Commitprompt documentation design

The site is built from the Commitprompt 2 mark: a commit ring that resolves into
a prompt chevron. The palette is brand yellow (`#ffd51f`), ink (`#17140a`), and
cream (`#fffbea`). Draw the mark only through `BrandMark.astro`, which reads its
shapes from `apps/docs/scripts/brand.mjs`.

## Color and type

- Define colors as semantic Lumen tokens in `global.css`. Light and dark must each
  stay legible on their own.
- Use `.field` for the brand color block behind the header, page openings, and
  footer. It is yellow in light appearance and raised ink in dark.
- Keep terminals and the composer on ink in both appearances, like the icon tile.
- Use Outfit for headings because it matches the wordmark, Inter for reading, and
  Commit Mono for commands and commit messages.

## Layout and components

- Align the header, homepage, guide, and footer to the 80rem `--page-width`.
- Use Lumen v6 primitives, semantic tokens, public props, and public slots before
  adding custom markup. Import component styles individually, not the full bundle.
- Set documented `--ui-*` properties first. Styling a Lumen class in `global.css`
  or a page stylesheet is the fallback, so check those rules when upgrading Lumen.
- The homepage composer runs the CLI's own `formatCommitMessage`. Keep it importing
  from the package source so the preview cannot drift from the real output.
- Keep installation examples in Lumen CodeTabs. The selected package manager is
  shared between the homepage and the guide.
- Preserve guide section IDs and the full CLI and API reference. Search reads the
  published guide, so each section needs `data-guide-section` and a HeadingAnchor.
- The guide navigation reads as a branch with the current section filled. It
  becomes a horizontally scrollable row on small screens.
- On phones, the header collapses into the Lumen sheet. Docs, Releases, GitHub,
  search, and appearance must stay reachable at 320px.
- Astro removes the space between a line break and an inline element. Write
  `{' '}` where prose wraps next to `Code` or a link.

## Motion and appearance

The chevron advances once when a page opens. Nothing else animates on entry or on
scroll. In-page links glide, while opening a deep link lands on its section
directly. Astro ClientRouter handles page transitions and keeps the selected
appearance. Keep one UIPrimitives runtime in Base so controls initialize after
navigation. Reduced-motion preferences disable all of it, and no content depends
on animation.

## Verification

Run `pnpm run validate`. Browser checks cover all three routes in both themes,
320px through 1440px overflow, the composer, guide search, the phone menu,
keyboard tabs, clipboard commands, deep links, appearance across navigation and
history, and reduced motion. Capture before and after screenshots for material
visual changes at matching desktop and phone sizes; keep them outside the repository.
