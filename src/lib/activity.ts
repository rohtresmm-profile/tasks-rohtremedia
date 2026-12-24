// Phase 4.7C: how an activity row reads, for the card's feed ("added the
// Priority label to this card") and the board's Activity view ("... to
// ABC-012"). Rows come from the database triggers (20261201140000) and the
// older app and SQL logs (phase 3 to 4.6), which keep their wording.
import { fmtDateTime } from "./format";
import { powerupName } from "./powerups";

export const COMMENT_MAX = 5000;

/** A piece of a sentence: plain text, or a link. */
export type Part = string | { text: string; href: string };

const pad = (n: unknown) => String(n ?? "").padStart(3, "0");
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const q = (v: unknown) => `"${s(v)}"`;

/**
 * @param card  Part naming the card: "this card" in the card feed, or a link
 *              to the card in the board's Activity view.
 * @param boardCode the board's code, for links to other cards.
 */
export function activityParts(action: string, raw: unknown, card: Part, boardCode: string): Part[] {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const cardLink = (num: unknown, code = boardCode): Part => ({ text: `${code}-${pad(num)}`, href: `/b/${code}?card=${s(num)}` });
  switch (action) {
    // card itself
    case "card.create": return ["added ", card, d.list ? ` to ${s(d.list)}` : ""];
    case "card.copy": return ["copied ", card, " from ", cardLink(d.from_number, s(d.from_board) || boardCode)];
    case "card.repeat": return ["the Card repeater made ", card, " from ", cardLink(d.from_number)];
    case "card.repeat_set": return [`made `, card, ` repeat every ${s(d.every) || "week"}`];
    case "card.repeat_off": return ["stopped ", card, " from repeating"];
    case "card.voiceover": return ["made a voice-over for ", card, d.voice ? ` with the voice ${s(d.voice)}` : ""];
    case "card.move": return ["moved ", card, ` from ${s(d.from)} to ${s(d.to)}`];
    case "card.automation": switch (s(d.do)) {
      case "copy": return ["a board rule copied ", cardLink(d.from_number, s(d.from_board) || boardCode), ` to ${s(d.to)} as `, card];
      case "move": return ["a board rule moved ", card, ` to ${s(d.to)}`, d.board ? ` on ${s(d.board)}` : ""];
      case "create_card": return ["a scheduled rule created ", card, ` in ${s(d.to)}`];
      case "archive": return ["a board rule archived ", card];
      case "complete": return ["a board rule marked ", card, " complete"];
      case "incomplete": return ["a board rule marked ", card, " not complete"];
      case "add_label": return [`a board rule added the ${q(d.label)} label to `, card];
      case "remove_label": return [`a board rule removed the ${q(d.label)} label from `, card];
      case "add_member": return [`a board rule added ${s(d.member)} to `, card];
      case "remove_member": return [`a board rule removed ${s(d.member)} from `, card];
      case "set_due": return ["a board rule set the due date of ", card, ` ${s(d.days)} day${d.days === 1 ? "" : "s"} ahead`];
      case "remove_due": return ["a board rule removed the due date from ", card];
      default: return ["a board rule changed ", card];
    }
    case "automation.create": return ["added an automation rule"];
    case "automation.edit": return ["changed an automation rule"];
    case "automation.delete": return ["deleted an automation rule"];
    case "card.move_board": return ["moved ", card, ` to this board from ${s(d.from_board)}`, d.to ? ` (list ${s(d.to)})` : ""];
    case "card.titles":
      // The chosen title did not change: only the other A/B options (B or C) were edited.
      if (d.from && d.from === d.to) return ["edited the A/B title options of ", card];
      return d.from ? ["changed the title of ", card, ` from ${q(d.from)} to ${q(d.to)}`] : ["set the title of ", card, ` to ${q(d.to)}`];
    case "card.rename": return ["renamed ", card, d.title ? ` to ${q(d.title)}` : ""];
    case "card.description": return ["edited the description of ", card];
    case "card.complete": return ["marked ", card, " as complete"];
    case "card.reopen": return ["marked ", card, " as not complete"];
    case "card.archive": return ["archived ", card];
    case "card.restore": return ["sent ", card, " back to the board"];
    case "card.delete": return [`deleted the card ${s(d.code)}`];
    case "card.expired": return [`${s(d.code) || "a card"} was deleted by the 15-day rule`];
    case "list.create": return [`added the list ${s(d.list)}`];
    case "list.archive": return [`archived the list ${s(d.list)}`];
    case "list.restore": return [`restored the list ${s(d.list)}`];
    case "list.delete": return [`deleted the list ${s(d.list)} and its cards`];
    case "list.expired": return [`the archived list ${s(d.list)} was deleted by the 15-day rule`];
    case "list.kind": return [`made ${s(d.list)} the ${s(d.kind) === "normal" ? "normal" : s(d.kind)} list`];
    case "list.sort": return [`sorted the list ${s(d.list)}`];
    case "list.defaults": return ["added the usual lists"];
    case "card.keep": return ["kept ", card, ` 15 more days${d.until ? ` (until ${fmtDateTime(s(d.until))})` : ""}`];
    case "card.due": return d.due ? ["set the due date of ", card, ` to ${fmtDateTime(s(d.due))}`] : ["removed the due date from ", card];
    case "card.render": return d.host ? ["added the render link", ` (${s(d.host)})`, " to ", card] : ["removed the render link from ", card];
    case "card.published": return d.host ? ["added the published link", ` (${s(d.host)})`, " to ", card] : ["removed the published link from ", card];
    case "card.cover": return ["changed the cover of ", card];
    case "card.template": return ["made ", card, " a template"];
    case "card.untemplate": return ["made ", card, " a normal card"];
    // labels, members
    case "card.label_add": return [`added the ${d.label ? q(d.label) : "colour"} label to `, card];
    case "card.label_remove": return [`removed the ${d.label ? q(d.label) : "colour"} label from `, card];
    case "card.labels": return ["changed the labels of ", card];
    case "card.member_add": return d.self ? ["joined ", card] : [`added ${s(d.member)} to `, card];
    case "card.member_remove": return d.self ? ["left ", card] : [`removed ${s(d.member)} from `, card];
    case "card.members": return ["changed the members of ", card];
    // checklists
    case "check.add": return [`added the checklist ${q(d.checklist)} to `, card];
    case "check.item_add": return [`added ${q(d.item)} to ${q(d.checklist)} on `, card];
    case "check.item_done": return [`completed ${q(d.item)} on `, card];
    case "check.item_undone": return [`marked ${q(d.item)} not done on `, card];
    case "check.item_convert": return [`converted ${q(d.item)} from a checklist on `, card, " to the card ", cardLink(d.number)];
    // attachments, scripts, files
    case "card.link_add":
      if (d.kind === "reference") return [`added the reference video ${q(d.title || d.host)} to `, card];
      return [`attached ${q(d.title || d.host)}`, d.host && d.title ? ` (${s(d.host)})` : "", " to ", card];
    case "card.link_remove":
      if (d.kind === "reference") return [`removed the reference video ${q(d.title || d.host)} from `, card];
      return [`removed the attachment ${q(d.title || d.host)} from `, card];
    case "card.script_add": return [`added the script ${q(d.file)} to `, card];
    case "card.script_remove": return [`removed the script ${q(d.file)} from `, card];
    case "file.add": return [`uploaded ${q(d.file)} to `, card];
    case "file.replaced": return [`replaced ${q(d.file)} on `, card];
    case "file.remove": return [`deleted ${q(d.file)} from `, card];
    case "file.expired": return [`${q(d.file)} was deleted from `, card, " by the 15-day rule"];
    // custom fields (old and new value)
    case "card.field":
      if (!d.to) return [`cleared ${s(d.field)} on `, card, d.from ? ` (was ${q(d.from)})` : ""];
      if (!d.from) return [`set ${s(d.field)} to ${q(d.to)} on `, card];
      return [`changed ${s(d.field)} from ${q(d.from)} to ${q(d.to)} on `, card];
    case "card.comment": return ["commented on ", card];
    case "card.edit": return [`edited the ${s(d.section) || "content"} of `, card];
    case "board.background": return ["changed the board background"];
    case "board.powerup": return [`switched ${d.on ? "on" : "off"} the ${powerupName(s(d.kind))} Power-Up`];
    case "board.about": return ["edited the board details"];
    case "board.update": return ["edited the board"];
    case "board.member_set": return [`changed a member's role${d.role ? ` to ${s(d.role)}` : ""}`];
    case "board.member_remove": return ["removed a member from the board"];
    case "board.join_link": return ["joined the board with the invite link"];
    case "board.link_create": return ["created the board invite link"];
    case "board.link_delete": return ["deleted the board invite link"];
    case "board.close": return ["closed the board"];
    case "board.reopen": return ["reopened the board"];
    case "board.archive": return ["archived the board"];
    case "board.restore": return ["restored the board"];
    case "board.create": return ["created the board"];
    default: return action.startsWith("board.") ? [action.slice(6).replace(/[._]/g, " ") + " (board)"] : [action.replace(/[._]/g, " "), " on ", card];
  }
}

/** "just now", "4 minutes ago", "3 hours ago", "yesterday", then the date and time. */
export function relTime(iso: string, now = Date.now()): string {
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (sec < 45) return "just now";
  if (sec < 3600) { const m = Math.max(1, Math.round(sec / 60)); return `${m} minute${m === 1 ? "" : "s"} ago`; }
  if (sec < 86400) { const h = Math.round(sec / 3600); return `${h} hour${h === 1 ? "" : "s"} ago`; }
  if (sec < 172800) return "yesterday";
  return fmtDateTime(iso);
}
