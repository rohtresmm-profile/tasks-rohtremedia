@AGENTS.md

# Rohtrello: working rules

- **UI standard:** every page, popup, panel or component you add or change
  must follow `docs/ui-standard.md` (tokens in `src/app/theme-standard.css`).
  Check the change against its checklist before calling the work done, and
  fix any mismatch yourself without being asked. No separate polish pass
  should ever be needed.
- Light mode only. No glow or lift on buttons. Motion follows the "Motion"
  section of `docs/ui-standard.md` (shared press, magnetic and spotlight from
  `src/components/motion.tsx`; never invent a one-off animation).
- New UI rules go into `theme-standard.css` (or use its tokens in
  `theme-unify.css`); never add raw sizes, radii or colours.
