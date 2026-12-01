# Project instructions

Read [DESIGN.md](DESIGN.md) before editing the frontend. Identify the user task, the visual focal point, and the state change that earns motion. For a new effect, compare at least two relevant references from the configured registries and record the choice when it changes the design direction.

Use the current static HTML, CSS, browser modules and local GSAP. For a selected registry component, install it with shadcn and compare the installed source with its registry entry before mounting it. Keep the component source and the app adapter in `ui-registry` and rebuild the static assets with `npm run build:ui`.

After frontend changes, open the real route at desktop and mobile widths, exercise the primary action with keyboard and pointer, and check the reduced-motion state. Report fixture coverage separately from live backend coverage.
