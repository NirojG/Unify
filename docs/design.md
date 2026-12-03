# Unify design system

The supplied graduation-cap logo is the brand source. Its blue anchors navigation and primary actions; mint surfaces add warmth to service previews and supporting content. White cards, dark readable text, generous spacing, and visible keyboard focus connect Jobs, AI, and account screens.

The visual reference is [suprimkarki5585/Unify](https://github.com/suprimkarki5585/Unify), reviewed at commit `d75b813`. Its mint palette and community-oriented idea informed this iteration. No source code, database connection, credentials, or embedded logo data from that repository are incorporated. The user's supplied logo is used directly.

Shared source styles live in `shared/`. Run `node scripts/build.mjs` after editing them to update each site's deployable `assets/` directory. The supplied JPEG is copied intact. No image generation or replacement artwork is involved.

The layout starts with a single column and touch-sized controls. Wider screens add columns and supporting navigation. Reduced-motion preferences are respected. Guests can browse jobs and use AI; account controls do not imply cloud bookmark or chat synchronization.
