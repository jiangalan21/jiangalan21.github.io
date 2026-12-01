# Projects page restructure: design

**Why:** the landing page should be a quick, balanced overview for both recruiters and people interested in aj's design work. The full catalogue moves to its own Projects page, split into Design and Software.

## Goals
- Landing page Projects section: the One 4 One belt buckle as a full-width feature card, then 3 software cards (onda, Lane, Dayger), then a "See all projects" link to `projects.html`.
- New `projects.html`: same nav, look and footer as the landing page. A Design section (the buckle card) and a Software section (all 8 existing cards, content unchanged).
- The buckle card opens the rendered One 4 One page, hosted at `/projects/one-4-one.html` (aj's standalone, self-contained HTML export).
- Section headings ("Projects", "Stuff", and the new page's headings) are left-aligned, fleur included.

## Non-goals
- No changes to project card content, the About section, or Stuff.
- No new build step.

## Approaches considered
- **A (picked by aj):** buckle as one wide card above the software row. Gives design work equal visual weight without a thin one-card "Design" label.
- B: "Design" / "Software" labels on the landing page too. Dropped: a label over a single card looks thin.

## Constraints and builder calls
- `styles.css` is a compiled Tailwind v4 build with no config in the repo, so new styles go in `theme.css` (only reuse Tailwind classes that already exist in `styles.css`).
- Feature card: image from the zip's PNG (converted to webp in `/logos/`), title "One 4 One", subtitle "(Belt Buckle Concept)", one-line blurb from the artboard, "Design" tag. Stacks image over text on mobile.
- Nav on `projects.html`: About / Projects / Stuff links point back to `index.html#…`; "Projects" is the current page.
- The landing page keeps full copies of the 3 featured cards (duplicated markup; no JS templating) to stay plain HTML.
