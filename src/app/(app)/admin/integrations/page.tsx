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
import { Group } from "@/components/ui/core/setting";

export const metadata = { title: "Integrations · Admin" };

export default async function IntegrationsPage() {
  const list = await loadIntegrations();
  return (
    <div className="ad-stack">
      <Group title="Integrations" text="The API keys of the services Rohtrello uses. Open one to paste a new key, pick options or test it. A new key is used within a minute, with no redeploy.">
        <div className="ad-box ad-scroll">
          <table className="ad-table">
            <thead><tr><th>Service</th><th>Status</th><th>Key</th><th>Last changed</th><th aria-label="Open" /></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.provider} data-link="">
                  <td>
                    <Link href={`/admin/integrations/${i.provider}`} className="ad-cell" transitionTypes={["nav-forward"]}>
                      <span><b>{i.name}</b><small>{i.what}</small></span>
                    </Link>
                  </td>
                  <td><IntegrationStatus info={i} /></td>
                  <td><span className="ad-mono">{i.source === "panel" ? `…${i.hint}` : i.source === "server" ? i.envKey : "—"}</span></td>
                  <td>{i.updatedAt ? <time dateTime={i.updatedAt} title={fmtDateTime(i.updatedAt)}>{fmtAgo(i.updatedAt)}</time> : "Never"}</td>
                  <td data-end=""><span className="ad-go"><IconChevron size={16} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ad-foot">{list.length} services · {list.filter((i) => i.source !== "none").length} connected</p>
        </div>
      </Group>

      <Group title="Tests">
        <DubTest ready={list.find((c) => c.provider === "elevenlabs")?.source !== "none"} />
      </Group>
    </div>
  );
}
