# Motion and Rendering

## Principles
- Keep text readable and stable. Hero copy has no scroll opacity fade, filter, animated shadow, or transform; the plant and roots carry the visual motion.
- Motion should explain a state or spatial relationship, not decorate every control. Do not animate scientific values or imply measured growth, recovery, or certainty.
- Prefer the existing SVG + React/CSS implementation; add no animation framework without a measured need.
- Respect `prefers-reduced-motion`: show the fully grown, static root illustration and expose all explanatory captions. No continuous idle loops.
- Keep mobile rendering lightweight: transforms/opacity for decorative effects, no repeated layout reads outside the visible hero, and no large animated background scenes.

## Current hero implementation
`apps/web/src/components/GrowingRoot.tsx` maps page scroll progress to the plant, SVG root strokes, depth readout, and one active explanatory caption. It schedules at most one `requestAnimationFrame` per scroll/resize burst, coalesces updates, and uses `IntersectionObserver` to stop scheduling geometry work while the hero is outside the viewport. Browsers without `IntersectionObserver` use the existing scroll-linked fallback. Reduced-motion mode skips the scroll-linked update effect and renders the complete illustration plus static captions.

The illustration is explicitly labelled illustrative, not a measurement of any real field. Keep `aria-hidden` and live-caption semantics intact when changing it. The H1 must remain crisp throughout the full scroll lifecycle; do not add opacity/blur animation to `.vy-hero-copy` or its ancestors.

## Adapted motion reference
The upstream [Rossark motion skill](https://github.com/rossark0/rossark-motion-skill) was reviewed for web-applicable principles. The useful adaptations are a single source of truth for scene progress, restrained motion, transform/pivot discipline where motion exists, avoiding opacity dimming of important copy, visibility-aware work, and a meaningful reduced-motion still. Platform-specific APIs and dependencies do not apply to this React/Vite app. No Rossark skill was installed locally and no package was added.

## Verification and limits
Hero text styles were inspected in a local browser: computed copy/title opacity is `1`, filters are `none`, transforms are `none`, and the inspected stage/section ancestors also had no filter, opacity fade, or transform. Mobile and reduced-motion browser verification should be repeated against the currently served build before release. Production build output still reports the existing Zod annotation warnings and a minified chunk just over 500 kB; this change adds no runtime dependency.
