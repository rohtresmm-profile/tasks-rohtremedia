"use client";

import { useRef, useState } from "react";
import {
  IconArchive, IconBell, IconCopy, IconFilter, IconGridView, IconLink, IconListView, IconMore, IconMove, IconPencil, IconPlug, IconPlus, IconShare, IconStar, IconTag, IconTrash,
} from "@/components/icons";
import { Button, type ButtonKind, type ControlSize } from "@/components/ui/core/button";
import { Dialog } from "@/components/ui/core/dialog";
import { Drawer } from "@/components/ui/core/drawer";
import type { Align, Side } from "@/components/ui/core/floating";
import { IconButton } from "@/components/ui/core/icon-button";
import { Menu, MenuItem, MenuLabel, MenuLine } from "@/components/ui/core/menu";
import { Popover } from "@/components/ui/core/popover";
import { Select, type Option } from "@/components/ui/core/select";
import { usePopup, type Steps } from "@/components/ui/core/steps";
import { Switch } from "@/components/ui/core/switch";
import { TabPanel, Tabs } from "@/components/ui/core/tabs";
import { Tooltip, TooltipGroup } from "@/components/ui/core/tooltip";

const KINDS: { kind: ButtonKind; label: string }[] = [
  { kind: "primary", label: "Save" }, { kind: "secondary", label: "Edit" }, { kind: "danger", label: "Delete for good" }, { kind: "quiet", label: "Cancel" },
];
const SIZES: { size: ControlSize; label: string }[] = [
  { size: "sm", label: "Small 32" }, { size: "md", label: "Medium 36" }, { size: "lg", label: "Large 40" }, { size: "xl", label: "Extra large 48" },
];
const LISTS: Option[] = ["Ideas", "Script", "Voice-over", "Thumbnail", "Editing", "Review", "Ready to publish", "Published"].map((label) => ({ value: label, label }));
const LONG: Option[] = Array.from({ length: 40 }, (_, i) => ({ value: `${i + 1}`, label: `Option ${i + 1}` }));
const HINTS: Option[] = [
  { value: "view", label: "Can view", hint: "Sees the board, changes nothing" },
  { value: "edit", label: "Can edit", hint: "Adds and moves cards" },
  { value: "admin", label: "Admin", hint: "Also manages people and settings" },
  { value: "off", label: "Not available", hint: "A choice that is switched off", disabled: true },
];

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="cs-section" aria-labelledby={`cs-${id}`}>
      <h2 id={`cs-${id}`}>{title}</h2>
      <p>{note}</p>
      <div className="cs-box">{children}</div>
    </section>
  );
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="cs-row"><span className="cs-label">{label}</span><div className="cs-items">{children}</div></div>;
}

// ------------------------------------------------------------ sample popup contents
function CopyStep() {
  const popup = usePopup();
  const [list, setList] = useState("Script");
  return (
    <>
      <label className="ui-field"><span>Name</span><input className="ui-input" defaultValue="Sample card" /></label>
      <div className="ui-field"><span>List</span><Select ariaLabel="List" options={LISTS} value={list} onChange={setList} size="sm" /></div>
      <Button kind="primary" size="sm" full onClick={popup.close}>Copy</Button>
    </>
  );
}
function MoreStep() {
  const popup = usePopup();
  return (
    <>
      <p className="cs-text">A third screen. The arrow goes back one step at a time.</p>
      <Button size="sm" full onClick={popup.back}>Back</Button>
    </>
  );
}
function StepsHome() {
  const popup = usePopup();
  return (
    <>
      <label className="ui-field"><span>Type something, open a step, come back: the text stays</span><input className="ui-input" placeholder="Your text" /></label>
      <Button size="sm" full onClick={() => popup.go("copy")}>Open &quot;Copy card&quot;</Button>
      <Button size="sm" full onClick={() => popup.go("more")}>Open a short step</Button>
    </>
  );
}
const STEPS: Steps = {
  copy: { title: "Copy card", content: <CopyStep /> },
  more: { title: "Short step", content: <MoreStep /> },
};
function LongText({ rows = 24 }: { rows?: number }) {
  return <>{Array.from({ length: rows }, (_, i) => <p className="cs-text" key={i}>Line {i + 1}. Long content scrolls inside, with one scroll bar.</p>)}</>;
}
function ActionRows() {
  return (
    <>
      <MenuItem icon={<IconPencil size={18} />} shortcut="E">Rename</MenuItem>
      <MenuItem icon={<IconCopy size={18} />} step="copy">Copy card</MenuItem>
      <MenuItem icon={<IconMove size={18} />} note="To another list or board">Move</MenuItem>
      <MenuItem icon={<IconShare size={18} />} disabled>Share (not available)</MenuItem>
      <MenuLine />
      <MenuItem icon={<IconArchive size={18} />}>Archive</MenuItem>
      <MenuItem icon={<IconTrash size={18} />} danger>Delete</MenuItem>
    </>
  );
}

// ------------------------------------------------------------ sections
function Buttons() {
  const [busy, setBusy] = useState(false);
  const work = () => { setBusy(true); window.setTimeout(() => setBusy(false), 2000); };
  return (
    <Section id="buttons" title="Buttons" note="Four kinds, four heights. White buttons keep their colour on hover, red ones darken a little, all shrink slightly when pressed.">
      {KINDS.map((k) => (
        <Row key={k.kind} label={k.kind[0].toUpperCase() + k.kind.slice(1)}>
          {SIZES.map((s) => <Button key={s.size} kind={k.kind} size={s.size}>{k.label}</Button>)}
          <Button kind={k.kind} disabled>Disabled</Button>
        </Row>
      ))}
      <Row label="With icon">
        <Button kind="primary" icon={<IconPlus size={16} />}>Create</Button>
        <Button icon={<IconFilter size={16} />} size="md">Filter</Button>
        <Button risky icon={<IconTrash size={16} />} size="sm">Remove</Button>
        <Button href="/design" iconEnd={<IconLink size={16} />}>Link to the board preview</Button>
      </Row>
      <Row label="Working (2 seconds)">
        <Button kind="primary" loading={busy} onClick={work}>Save changes</Button>
        <Button loading={busy} onClick={work}>Save changes</Button>
        <IconButton label="Star" icon={<IconStar size={18} />} size="md" loading={busy} onClick={work} />
      </Row>
    </Section>
  );
}

function IconButtons() {
  const [star, setStar] = useState(true);
  const bar = (
    <TooltipGroup>
      <IconButton size="md" label="Filter" icon={<IconFilter size={18} />} />
      <IconButton size="md" label="Power-Ups" icon={<IconPlug size={18} />} />
      <IconButton size="md" label="Notifications" icon={<IconBell size={18} />} />
      <IconButton size="md" label="Share" icon={<IconShare size={18} />} />
    </TooltipGroup>
  );
  return (
    <Section id="icons" title="Icon buttons and tooltips" note="On hover only the icon gets darker, never a square behind it. The label shows after a short rest; moving along a toolbar shows the next one at once.">
      <Row label="Sizes">
        <IconButton size="sm" label="Small, 32" icon={<IconMore size={16} />} />
        <IconButton size="md" label="Medium, 36" icon={<IconMore size={18} />} />
        <IconButton size="lg" label="Large, 40" icon={<IconMore size={18} />} />
        <IconButton size="md" label="Disabled" icon={<IconMore size={18} />} disabled />
      </Row>
      <Row label="On and off"><IconButton size="md" label={star ? "Remove star" : "Star"} selected={star} aria-pressed={star} icon={<IconStar size={18} />} onClick={() => setStar(!star)} /></Row>
      <Row label="Toolbar">{bar}</Row>
      <Row label="On a dark bar"><div className="cs-dark">{bar}</div></Row>
      <Row label="Tooltip sides">
        {(["top", "bottom", "left", "right"] as Side[]).map((side) => (
          <Tooltip key={side} label={`Opens on the ${side}`} side={side} hint={side === "top" ? "T" : undefined}><Button size="sm">{side[0].toUpperCase() + side.slice(1)}</Button></Tooltip>
        ))}
      </Row>
    </Section>
  );
}

function Popups() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [ticks, setTicks] = useState({ labels: true, dates: false });
  return (
    <Section id="popups" title="Popups and menus" note="Same opening and closing everywhere. A second screen replaces the content in the same place, with a back arrow. Esc, × and a click outside close it.">
      <Row label="Popup sizes">
        {(["sm", "md", "lg"] as const).map((size) => (
          <Popover key={size} size={size} title="Labels" trigger={<Button size="md">{{ sm: "Small 280", md: "Medium 320", lg: "Large 400" }[size]}</Button>}>
            <label className="ui-field"><span>Label name</span><input className="ui-input" placeholder="Name" /></label>
            <Button kind="primary" size="sm" full>Save</Button>
          </Popover>
        ))}
      </Row>
      <Row label="Popup contents">
        <Popover title="Card" steps={STEPS} trigger={<Button size="md">With steps</Button>}><StepsHome /></Popover>
        <Popover title="Long content" trigger={<Button size="md">Long content</Button>}><LongText /></Popover>
        <Popover title="Dropdown inside" trigger={<Button size="md">Dropdown inside</Button>}>
          <div className="ui-field"><span>List</span><Select ariaLabel="List" options={LISTS} defaultValue="Ideas" size="sm" /></div>
          <div className="ui-field"><span>Long list</span><Select ariaLabel="Long list" options={LONG} defaultValue="30" size="sm" /></div>
        </Popover>
        <Button size="md" onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>Opened by the page</Button>
        {anchor && <Popover anchor={anchor} onClose={() => setAnchor(null)} title="Opened by the page"><p className="cs-text">The way today&apos;s popups are used, so screens can switch over one at a time.</p></Popover>}
      </Row>
      <Row label="Menus">
        <Menu label="Card actions" steps={STEPS} trigger={<Button size="md">Card actions</Button>}><ActionRows /></Menu>
        <Menu label="Card actions" steps={STEPS} align="end" trigger={<IconButton size="md" label="Card actions" icon={<IconMore size={18} />} />}><ActionRows /></Menu>
        <Menu label="Show on cards" trigger={<Button size="md">With ticks</Button>}>
          <MenuLabel>Show on cards</MenuLabel>
          <MenuItem checked={ticks.labels} keepOpen onSelect={() => setTicks({ ...ticks, labels: !ticks.labels })}>Labels</MenuItem>
          <MenuItem checked={ticks.dates} keepOpen onSelect={() => setTicks({ ...ticks, dates: !ticks.dates })}>Dates</MenuItem>
        </Menu>
        <Menu label="Beside the button" side="right" trigger={<Button size="md">Beside the button</Button>}><ActionRowsShort /></Menu>
      </Row>
    </Section>
  );
}
function ActionRowsShort() {
  return (
    <>
      <MenuItem icon={<IconTag size={18} />}>Edit labels</MenuItem>
      <MenuItem icon={<IconMove size={18} />}>Move</MenuItem>
      <MenuItem icon={<IconArchive size={18} />}>Archive</MenuItem>
    </>
  );
}

function Fields() {
  const [list, setList] = useState("Editing");
  const [on, setOn] = useState(true);
  return (
    <Section id="fields" title="Dropdowns, fields and switches" note="The dropdown list is as wide as its field, shows a tick on the current choice, and scrolls inside when it is long. Type a letter to jump.">
      <Row label="Dropdown">
        <Select ariaLabel="List" options={LISTS} value={list} onChange={setList} className="cs-w" />
        <Select ariaLabel="List, small" options={LISTS} value={list} onChange={setList} size="sm" />
        <Select ariaLabel="Role" options={HINTS} defaultValue="edit" />
        <Select ariaLabel="Long list" options={LONG} defaultValue="25" />
        <Select ariaLabel="Nothing chosen" options={LISTS} />
        <Select ariaLabel="Disabled" options={LISTS} defaultValue="Ideas" disabled />
      </Row>
      <Row label="Text field">
        <input className="ui-input cs-w" aria-label="Text" placeholder="Placeholder" />
        <input className="ui-input cs-w" aria-label="Filled" defaultValue="Filled in" />
        <input className="ui-input cs-w" aria-label="Disabled" defaultValue="Disabled" disabled />
      </Row>
      <Row label="Switch">
        <Switch label="Email digest" checked={on} onChange={setOn} />
        <Switch label="Email digest state" showState checked={on} onChange={setOn} />
        <Switch label="Disabled" disabled defaultChecked />
      </Row>
    </Section>
  );
}

const FILE_TABS = [{ value: "all", label: "All", count: 12 }, { value: "images", label: "Images", count: 8 }, { value: "audio", label: "Audio", count: 4 }];
function TabsSection({ view }: { view: "list" | "grid" }) {
  const [tab, setTab] = useState("all");
  return (
    <Section id="tabs" title="Tabs" note="The pill style you have today. The white pill glides to the tab you pick; arrow keys move too.">
      <Row label="Medium">
        <Tabs label="Files" id="cs-files" items={FILE_TABS} value={tab} onChange={setTab} />
        <TabPanel tabs="cs-files" value={tab} className="cs-text">Showing: {FILE_TABS.find((t) => t.value === tab)?.label}</TabPanel>
      </Row>
      <Row label="Small"><Tabs label="Files, small" size="sm" items={FILE_TABS} value={tab} onChange={setTab} /></Row>
      <Row label="Full width"><div className="cs-w2"><Tabs label="Files, full width" full items={FILE_TABS} value={tab} onChange={setTab} /></div></Row>
      <Row label="As links">
        <Tabs label="View" value={view} items={[
          { value: "list", label: "List", icon: <IconListView size={16} />, href: "/design/components?view=list" },
          { value: "grid", label: "Grid", icon: <IconGridView size={16} />, href: "/design/components?view=grid" },
        ]} />
      </Row>
    </Section>
  );
}

type Which = null | "sm" | "md" | "lg" | "xl" | "long";
function Panels() {
  const [dialog, setDialog] = useState<Which>(null);
  const [drawer, setDrawer] = useState<null | "right" | "left">(null);
  // What was open last stays drawn while it fades out.
  const lastDialog = useLast(dialog);
  const lastDrawer = useLast(drawer);
  const close = () => setDialog(null);
  const isQuestion = lastDialog === "sm";
  return (
    <Section id="panels" title="Dialogs and side panels" note="The page behind is dimmed and does not scroll. Focus stays inside and returns to the button when it closes.">
      <Row label="Dialogs">
        <Button size="md" onClick={() => setDialog("sm")}>Question 400</Button>
        <Button size="md" onClick={() => setDialog("md")}>Form 560</Button>
        <Button size="md" onClick={() => setDialog("lg")}>Large 760</Button>
        <Button size="md" onClick={() => setDialog("xl")}>Extra large 1040</Button>
        <Button size="md" onClick={() => setDialog("long")}>Long content</Button>
      </Row>
      <Row label="Side panels">
        <Button size="md" onClick={() => setDrawer("right")}>From the right</Button>
        <Button size="md" onClick={() => setDrawer("left")}>From the left</Button>
      </Row>
      <Dialog
        open={dialog !== null}
        onClose={close}
        question={isQuestion}
        size={lastDialog === "long" ? "md" : lastDialog ?? "md"}
        title={isQuestion ? "Delete this sample?" : lastDialog === "long" ? "Long content" : "Sample form"}
        description={isQuestion ? "This is only a test. Nothing is deleted." : undefined}
        footer={<>
          <Button kind="quiet" onClick={close}>Cancel</Button>
          {isQuestion ? <Button kind="danger" onClick={close}>Delete</Button> : <Button kind="primary" onClick={close}>Save</Button>}
        </>}
      >
        {isQuestion ? null : lastDialog === "long" ? <LongText rows={40} /> : (
          <div className="cs-form">
            <label className="ui-field"><span>Name</span><input className="ui-input" placeholder="Name" /></label>
            <div className="ui-field"><span>List</span><Select ariaLabel="List" options={LISTS} defaultValue="Ideas" size="sm" /></div>
            <label className="ui-field"><span>Notes</span><textarea className="ui-input" placeholder="Notes" /></label>
            <div className="cs-items">
              <Popover title="Popup in a dialog" steps={STEPS} trigger={<Button size="sm">Popup in a dialog</Button>}><StepsHome /></Popover>
              <Menu label="Menu in a dialog" steps={STEPS} trigger={<Button size="sm">Menu in a dialog</Button>}><ActionRows /></Menu>
            </div>
          </div>
        )}
      </Dialog>
      <Drawer open={drawer !== null} side={lastDrawer ?? "right"} onClose={() => setDrawer(null)} title="Side panel" steps={{ ...STEPS, long: { title: "Long page", content: <LongText rows={40} /> } }}>
        <DrawerHome />
      </Drawer>
    </Section>
  );
}
function DrawerHome() {
  const popup = usePopup();
  return (
    <>
      <Button size="md" full onClick={() => popup.go("copy")}>Open &quot;Copy card&quot;</Button>
      <Button size="md" full onClick={() => popup.go("long")}>Open a long page</Button>
      <Menu label="Menu in a panel" trigger={<Button size="md" full>Menu in a panel</Button>}><ActionRowsShort /></Menu>
    </>
  );
}
function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

// ------------------------------------------------------------ screen edge test
type Kind = "steps" | "menu" | "long" | "select";
const PINS: { at: string; align: Align }[] = [
  { at: "top left", align: "start" }, { at: "top center", align: "center" }, { at: "top right", align: "end" },
  { at: "middle left", align: "start" }, { at: "middle right", align: "start" },
  { at: "bottom left", align: "start" }, { at: "bottom center", align: "center" }, { at: "bottom right", align: "start" },
];
function EdgeTest() {
  const [on, setOn] = useState(false);
  const [kind, setKind] = useState<Kind>("steps");
  const start = useRef<HTMLButtonElement>(null);
  return (
    <Section id="edges" title="Screen edge test" note="Puts a button in every corner and on every edge of the window. Open each one: nothing may be cut off, and every popup must stay 8px inside the screen.">
      <Row label="Test"><Button ref={start} kind="primary" size="md" onClick={() => setOn(true)}>Start the edge test</Button></Row>
      {on && (
        <div className="cs-edges">
          <div className="cs-edges-mid">
            <Tabs label="What opens" value={kind} onChange={(v) => setKind(v as Kind)} items={[
              { value: "steps", label: "Popup" }, { value: "long", label: "Long popup" }, { value: "menu", label: "Menu" }, { value: "select", label: "Dropdown" },
            ]} />
            <Button size="md" onClick={() => { setOn(false); start.current?.focus(); }}>Stop the test</Button>
          </div>
          {PINS.map(({ at, align }) => {
            const trigger = <Button size="md">Open</Button>;
            return (
              <div key={at} className="cs-pin" data-at={at}>
                {kind === "steps" && <Popover title="Edge test" align={align} steps={STEPS} trigger={trigger}><StepsHome /></Popover>}
                {kind === "long" && <Popover title="Edge test" align={align} trigger={trigger}><LongText /></Popover>}
                {kind === "menu" && <Menu label="Edge test" align={align} steps={STEPS} trigger={trigger}><ActionRows /></Menu>}
                {kind === "select" && <Select ariaLabel="Edge test" options={LONG} defaultValue="12" size="sm" />}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

export function ComponentSheet({ view }: { view: "list" | "grid" }) {
  return (
    <div className="page-inner cs">
      <header className="cs-head">
        <h1>Component sheet</h1>
        <p>Every shared part of the new design, for testing. Sample content only, nothing is saved.</p>
      </header>
      <EdgeTest />
      <Buttons />
      <IconButtons />
      <Popups />
      <Fields />
      <TabsSection view={view} />
      <Panels />
    </div>
  );
}
