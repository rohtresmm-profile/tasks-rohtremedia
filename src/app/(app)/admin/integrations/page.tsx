// Admin → Integrations (2026-12-24; list + detail like OpenRouter's Keys,
// 2026-12-25): the third-party API keys Rohtrello uses. Change them any time
// (no redeploy); the server settings are the fallback. Keys are kept
// encrypted (Supabase Vault) and never shown again.
import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { loadIntegrations } from "./info";
import { IntegrationStatus } from "./integration-card";
import { DubTest } from "./dub-test";

export const metadata = { title: "Integrations · Admin" };

export default async function IntegrationsPage() {
  const list = await loadIntegrations();
  return (
    <section className="ig">
      <header className="ig-top">
        <h2>Integrations</h2>
        <p>The API keys of the services Rohtrello uses. Open one to paste a new key, pick options or test it. A new key is used within a minute, with no redeploy.</p>
      </header>

      <div className="igt" role="table" aria-label="Integrations">
        <div className="igt-row igt-headrow" role="row">
          <span role="columnheader">Service</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">Key</span>
          <span role="columnheader">Last changed</span>
          <span aria-hidden="true" />
        </div>
        {list.map((i) => (
          <Link key={i.provider} href={`/admin/integrations/${i.provider}`} className="igt-row" role="row" transitionTypes={["nav-forward"]}>
            <span className="igt-name" role="cell"><b>{i.name}</b><small>{i.what}</small></span>
            <span role="cell"><IntegrationStatus info={i} short /></span>
            <span className="igt-key" role="cell">{i.source === "panel" ? `…${i.hint}` : i.source === "server" ? i.envKey : "—"}</span>
            <span className="igt-when" role="cell">{i.updatedAt ? <time dateTime={i.updatedAt} title={fmtDateTime(i.updatedAt)}>{fmtAgo(i.updatedAt)}</time> : "Never"}</span>
            <span className="igt-go" aria-hidden="true"><IconChevron size={16} /></span>
          </Link>
        ))}
        <div className="igt-foot">{list.length} services · {list.filter((i) => i.source !== "none").length} connected</div>
      </div>

      <h3 className="ig-sub">Tests</h3>
      <DubTest ready={list.find((c) => c.provider === "elevenlabs")?.source !== "none"} />
    </section>
  );
}
