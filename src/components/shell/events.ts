// Small window events that let separate shell pieces talk without a store:
// the dock, the sidebar or the "b" key open the board switcher; the dock
// toggles the inbox panel, which reports back whether it is open.
export const OPEN_SWITCHER = "rt:open-switcher";
export const openSwitcher = () => window.dispatchEvent(new Event(OPEN_SWITCHER));

export const TOGGLE_INBOX = "rt:toggle-inbox";
export const INBOX_STATE = "rt:inbox-state";
export const toggleInbox = () => window.dispatchEvent(new Event(TOGGLE_INBOX));

export const OPEN_CREATE_BOARD = "rt:open-create-board";
export const openCreateBoard = () => window.dispatchEvent(new Event(OPEN_CREATE_BOARD));
