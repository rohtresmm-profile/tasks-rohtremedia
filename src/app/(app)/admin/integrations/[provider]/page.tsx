// Admin → Integrations → one service: settings rows like OpenRouter's key page.
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/ui/crumbs";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { isProvider, loadIntegrations } from "../info";
import { IntegrationCard, IntegrationStatus } from "../integration-card";

export const metadata = { title: "Integration · Admin" };

export default async function IntegrationPage({ params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isProvider(provider)) notFound();
  const info = (await loadIntegrations()).find((i) => i.provider === provider)!;
  return (
    <section className="ig">
      <Crumbs href="/admin/integrations" parent="Integrations" current={info.name} />
      <header className="ig-top">
        <h2>{info.name} <IntegrationStatus info={info} short /></h2>
        <p>
          {info.what}
          {info.updatedAt && <> · Changed by {info.updatedBy ?? "an admin"} <time dateTime={info.updatedAt} title={fmtDateTime(info.updatedAt)}>{fmtAgo(info.updatedAt)}</time></>}
        </p>
      </header>
      <IntegrationCard info={info} />
    </section>
  );
}
