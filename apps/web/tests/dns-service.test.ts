import { describe, expect, it } from "vitest";
import { applyMissingDnsRecords, getDomainDnsHealth } from "@/lib/dns/service";
import type { DnsProvider } from "@/lib/providers/types";

class FakeDnsProvider implements DnsProvider {
  public created: Array<{ type: string; name: string; value: string; priority?: number }> = [];

  constructor(private readonly records: Array<{ type: string; name: string; value: string; priority?: number }> = []) {}

  async getRecords() {
    return this.records;
  }

  async verifyEmailRecords(domain: string) {
    return { domain, status: "pending" as const, records: [] };
  }

  async createRecord(record: { type: string; name: string; value: string; priority?: number }) {
    this.created.push(record);
  }
}

describe("DNS health service", () => {
  it("returns health snapshot and aggregate status", async () => {
    const provider = new FakeDnsProvider([
      { type: "TXT", name: "example.com", value: "v=spf1 -all" }
    ]);

    const health = await getDomainDnsHealth("example.com", provider);

    expect(health.status).toBe("degraded");
    expect(health.records.some((record) => record.status === "mismatch")).toBe(true);
  });

  it("creates only missing required records", async () => {
    const provider = new FakeDnsProvider();
    const result = await applyMissingDnsRecords("example.com", provider);

    expect(result.created).toBe(5);
    expect(provider.created.every((record) => record.value !== "Pending Mailtrap DKIM selector")).toBe(true);
  });
});
