@AGENTS.md

# Rohtrello: working rules

- **UI standard:** every page, popup, panel or component you add or change
  must follow `docs/ui-standard.md` (tokens in
  `src/styles/tokens.css`).
  Check the change against its checklist before calling the work done, and
  fix any mismatch yourself without being asked. No separate polish pass
  should ever be needed.
- Light mode only. No glow or lift on buttons. Motion follows the "Motion"
  section of `docs/ui-standard.md` (shared press, magnetic and spotlight from
  `src/components/motion.tsx`; never invent a one-off animation).
- **Motion, typography and speed on everything new** (owner, 2026-12-24):
  every new screen, popup, button, list or card must use the 13 motions
  (press, tab indicator, counters, expanding cards, magnetic, spotlight, icon
  morphing, expanding buttons, slide direction, animated sorting, drag and
  drop, interruptible, animated undo) where they fit, the 5 typography rules
  (hierarchy, line height, letter spacing, contrast, proximity) and the
  perceived-speed rules (skeletons not spinners, held image space, blur-up,
  optimistic updates). How each is done: the Motion, Typography and Perceived
  speed sections of `docs/ui-standard.md`.
- New UI rules go into the file of their area in `src/styles/` with the
  `--ui-*` tokens; never into `base.css`, and never raw sizes, radii or colours.
