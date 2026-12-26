// Finds any open popup, menu, dropdown, dialog or side panel of the new design.
export const POPUP_OPEN = "#ui-overlays [data-ui-box], #ui-overlays .ui-dialog";
// The same plus the card window. Keyboard shortcuts (b, c, e, f) check it
// first, so they never act behind one.
export const OVERLAY_OPEN = `${POPUP_OPEN}, .cd-layer`;
