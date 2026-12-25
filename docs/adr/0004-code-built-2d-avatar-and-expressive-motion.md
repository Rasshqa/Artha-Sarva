# Code-Built Interactive 2D Avatar (Arva) and Expressive Purposeful Motion

Artha Sarva upgrades its Classic Google Workspace Material Design 3 Light Mode interface from static transitions to Expressive Purposeful Motion powered by `motion` (Framer Motion) and introduces **Arva**, a rigged multi-layer SVG 2D avatar built entirely in code as the visual persona of the **Agen Pembukuan**. **Arva** renders 12 state-driven expressions (wearing a gold `$` medallion), supports cursor eye/head tracking, autonomous breathing/blinking/idle-sleep loops, and interactive reactions, while keeping accounting tables and financial figures calm, high-contrast, and WCAG AA compliant.

## Considered Options

- **Static M3 Light Mode with no mascot or decorative motion (previous `DESIGN.md` MOTION 1 baseline):** Rejected because the competition rubric rewards memorable UI/UX and clear human-AI collaboration storytelling; purposeful motion and a living persona make autonomous tool execution and **Gerbang Persetujuan** checkpoints immediately legible to judges and everyday UMKM users.
- **External Rive/Lottie binary animations or static PNG sprite sheets:** Rejected because binary animation files are opaque to code review, harder to synchronize dynamically with real-time cursor tracking and 12 React workspace states, and add asset pipeline lock-in.
- **Full visual restyle to a dark/glassmorphic AI theme:** Rejected because UMKM bookkeepers rely on light, spreadsheet-familiar legibility, and a full theme rewrite would risk regressions across all six existing screens before the code freeze.

## Consequences

- All animations and **Arva** motion primitives must honor `@media (prefers-reduced-motion: reduce)` and preserve zero horizontal overflow on desktop (`1440x900`) and mobile (`390x844`).
- The application logo aligns with the geometric blue "A" ribbon motif while **Arva**'s gold medallion displays a `$` emblem.
