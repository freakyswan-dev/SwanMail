import { compareDnsRecords, getAggregateDomainStatus, type DnsRecordCheck } from "@/lib/dns/compare";
import { getExpectedEmailDnsRecords } from "@/lib/dns/records";
import type { DomainStatus } from "@prisma/client";
import type { DnsProvider } from "@/lib/providers/types";

export type DomainDnsHealth = {
  domain: string;
  status: DomainStatus;
  records: DnsRecordCheck[];
};

export async function getDomainDnsHealth(domain: string, provider: DnsProvider): Promise<DomainDnsHealth> {
  const expectedRecords = getExpectedEmailDnsRecords(domain);
  const actualRecords = await provider.getRecords(domain);
  const records = compareDnsRecords(expectedRecords, actualRecords);

  return {
    domain,
    status: getAggregateDomainStatus(records),
    records
  };
}

export async function applyMissingDnsRecords(domain: string, provider: DnsProvider): Promise<{ created: number }> {
  if (!provider.createRecord) {
    throw new Error("DNS provider does not support record creation");
  }

  const health = await getDomainDnsHealth(domain, provider);
  const missingRequired = health.records.filter((record) => record.mode === "required" && record.status === "missing");

  for (const record of missingRequired) {
    await provider.createRecord({
      type: record.type,
      name: record.name,
      value: record.value,
      ...("priority" in record ? { priority: record.priority } : {})
    });
  }

  return { created: missingRequired.length };
}
