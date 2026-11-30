// Small window events that let separate shell pieces talk without a store:
// the dock, the sidebar or the "b" key open the board switcher.
export const OPEN_SWITCHER = "rt:open-switcher";
export const openSwitcher = () => window.dispatchEvent(new Event(OPEN_SWITCHER));
