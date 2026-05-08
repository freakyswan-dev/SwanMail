import { createDomainAction, applyDomainDnsFixesAction, checkDomainDnsAction } from "@/app/actions/domains";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { getCloudflareConfig } from "@/lib/dns/cloudflare";
import { getExpectedEmailDnsRecords } from "@/lib/dns/records";
import type { DnsRecordCheck } from "@/lib/dns/compare";

export const dynamic = "force-dynamic";

const badgeClass: Record<string, string> = {
  verified: "bg-emerald-400/10 text-emerald-300",
  degraded: "bg-amber-400/10 text-amber-300",
  pending: "bg-slate-400/10 text-slate-300",
  disabled: "bg-rose-400/10 text-rose-300",
  valid: "bg-emerald-400/10 text-emerald-300",
  missing: "bg-slate-400/10 text-slate-300",
  mismatch: "bg-amber-400/10 text-amber-300",
  manual: "bg-cyan-400/10 text-cyan-300"
};

function recordRows(records: unknown, fallbackDomain: string): DnsRecordCheck[] {
  if (Array.isArray(records) && records.length > 0) {
    return records as DnsRecordCheck[];
  }

  return getExpectedEmailDnsRecords(fallbackDomain).map((record) => ({
    ...record,
    currentValue: null,
    status: record.mode === "manual" ? "manual" : "missing"
  }));
}

export default async function DomainsPage() {
  const domains = await prisma.domain.findMany({ orderBy: { createdAt: "desc" } });
  const cloudflare = getCloudflareConfig();
  const selectedDomain = domains[0];
  const records = selectedDomain ? recordRows(selectedDomain.verificationRecords, selectedDomain.domain) : [];

  return (
    <div>
      <h1 className="text-3xl font-semibold">Domains</h1>
      <p className="mt-2 text-slate-400">Add domains, check Cloudflare DNS, and apply safe email DNS fixes.</p>

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <Card>
          <h2 className="text-xl font-semibold">Domain setup wizard</h2>
          <p className="mt-2 text-sm text-slate-400">
            Cloudflare status: {cloudflare.configured ? "configured" : "not configured"}
          </p>

          <form action={createDomainAction} className="mt-6 flex gap-3">
            <label className="sr-only" htmlFor="domain">
              Domain
            </label>
            <input
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-cyan-500 focus:ring-2"
              id="domain"
              name="domain"
              placeholder="freakyswan.my.id"
              required
            />
            <button className="rounded-xl bg-cyan-400 px-4 py-3 font-semibold text-slate-950 hover:bg-cyan-300" type="submit">
              Add domain
            </button>
          </form>

          {selectedDomain ? (
            <div className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{selectedDomain.domain}</h3>
                  <p className="text-sm text-slate-400">Provider: {selectedDomain.provider}</p>
                </div>
                <div className="flex gap-2">
                  <form action={checkDomainDnsAction}>
                    <input name="id" type="hidden" value={selectedDomain.id} />
                    <button className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-cyan-400" type="submit">
                      Check DNS
                    </button>
                  </form>
                  <form action={applyDomainDnsFixesAction}>
                    <input name="id" type="hidden" value={selectedDomain.id} />
                    <button className="rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300" disabled={!cloudflare.configured} type="submit">
                      Apply fixes
                    </button>
                  </form>
                </div>
              </div>

              <div className="mt-6 overflow-hidden rounded-2xl border border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Expected</th>
                      <th className="px-4 py-3">Current</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {records.map((record) => (
                      <tr key={`${record.type}-${record.name}-${record.value}`}>
                        <td className="px-4 py-3 text-slate-300">{record.type}</td>
                        <td className="px-4 py-3 text-slate-300">{record.name}</td>
                        <td className="px-4 py-3 text-slate-400">{record.value}</td>
                        <td className="px-4 py-3 text-slate-400">{record.currentValue ?? "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-3 py-1 text-xs ${badgeClass[record.status]}`}>{record.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="mt-8 text-sm text-slate-400">Add a domain to see required DNS records.</p>
          )}
        </Card>

        <div className="grid gap-4">
          {domains.map((domain) => (
            <Card key={domain.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">{domain.domain}</h2>
                  <p className="text-sm text-slate-400">Provider: {domain.provider}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm ${badgeClass[domain.status]}`}>{domain.status}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={checkDomainDnsAction}>
                  <input name="id" type="hidden" value={domain.id} />
                  <button className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-cyan-400" type="submit">
                    Check DNS
                  </button>
                </form>
                <form action={applyDomainDnsFixesAction}>
                  <input name="id" type="hidden" value={domain.id} />
                  <button className="rounded-xl bg-cyan-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300" disabled={!cloudflare.configured} type="submit">
                    Apply fixes
                  </button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
