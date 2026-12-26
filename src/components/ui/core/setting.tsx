// The building blocks of Settings and the admin panel (PRODUCTION_UI.md P6):
//   <Group title text>   a heading with one white box (or table) under it
//   <Setting title text> a row in that box: words left, control right
// Rows go inside .ad-box (a <div>, <ul> or <form>); lines between them come by themselves.

export function Group({ title, text, count, end, id, children }: {
  title?: string;
  text?: React.ReactNode;
  /** How many things are in it, next to the title. */
  count?: number;
  /** A button at the right of the heading. */
  end?: React.ReactNode;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ad-group" id={id}>
      {(title || end) && (
        <header className="ad-group-head">
          <div>
            {title && <h2>{title}{count !== undefined && <span className="ad-n">{count}</span>}</h2>}
            {text && <p>{text}</p>}
          </div>
          {end}
        </header>
      )}
      {children}
    </section>
  );
}

export function Setting({ title, text, media, as: Tag = "div", children }: {
  title: React.ReactNode;
  text?: React.ReactNode;
  /** A picture before the words: avatar, board. */
  media?: React.ReactNode;
  /** label = clicking the words goes to the field · li = inside a <ul> */
  as?: "div" | "label" | "li";
  children?: React.ReactNode;
}) {
  return (
    <Tag className="ad-set">
      {media}
      <span className="ad-set-text"><b>{title}</b>{text && <small>{text}</small>}</span>
      {children}
    </Tag>
  );
}

/** Title of a settings page. */
export function PageHead({ title, text, children }: { title: React.ReactNode; text: React.ReactNode; children?: React.ReactNode }) {
  return <header className="pg-head"><div><h1>{title}</h1><p>{text}</p></div>{children}</header>;
}

const ROLES: Record<string, [string, string | undefined]> = {
  admin: ["Admin", "brand"], manager: ["Manager", "ink"], editor: ["Editor", "ok"], client: ["Client", undefined], member: ["Member", undefined],
};
/** Admin, Manager, Editor… as a small tag. */
export function RoleTag({ role }: { role: string }) {
  const [name, tone] = ROLES[role] ?? [role, undefined];
  return <span className="ui-tag" data-tone={tone}>{name}</span>;
}
