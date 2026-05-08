import { describe, expect, it } from "vitest";
import { compareDnsRecords, getAggregateDomainStatus } from "@/lib/dns/compare";
import type { ExpectedDnsRecord } from "@/lib/dns/records";
import type { DnsRecord } from "@/lib/providers/types";

const expected: ExpectedDnsRecord[] = [
  { type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82, mode: "required", notes: "MX" },
  { type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all", mode: "required", notes: "SPF" },
  { type: "TXT", name: "mailtrap._domainkey.example.com", value: "Pending Mailtrap DKIM selector", mode: "manual", notes: "DKIM" }
];

const actual: DnsRecord[] = [
  { id: "mx-1", type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82 },
  { id: "spf-1", type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all" }
];

describe("DNS record comparison", () => {
  it("classifies valid and manual records", () => {
    expect(compareDnsRecords(expected, actual)).toEqual([
      { ...expected[0], currentValue: "route1.mx.cloudflare.net", status: "valid" },
      { ...expected[1], currentValue: "v=spf1 include:_spf.mx.cloudflare.net ~all", status: "valid" },
      { ...expected[2], currentValue: null, status: "manual" }
    ]);
  });

  it("classifies missing and mismatched records", () => {
    const result = compareDnsRecords(expected.slice(0, 2), [
      { id: "spf-1", type: "TXT", name: "example.com", value: "v=spf1 -all" }
    ]);

    expect(result[0].status).toBe("missing");
    expect(result[0].currentValue).toBeNull();
    expect(result[1].status).toBe("mismatch");
    expect(result[1].currentValue).toBe("v=spf1 -all");
  });

  it("normalizes values by trimming stripping wrapping quotes lowercasing and removing trailing dots", () => {
    const result = compareDnsRecords(
      [{ type: "TXT", name: "Example.COM.", value: "Route1.MX.Cloudflare.NET.", mode: "required", notes: "Host value" }],
      [{ id: "txt-1", type: "txt", name: " example.com ", value: ' "route1.mx.cloudflare.net." ' }]
    );

    expect(result[0].status).toBe("valid");
    expect(result[0].currentValue).toBe(' "route1.mx.cloudflare.net." ');
  });

  it("treats MX priority mismatch as mismatch", () => {
    const result = compareDnsRecords(
      [{ type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82, mode: "required", notes: "MX" }],
      [{ id: "mx-1", type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 10 }]
    );

    expect(result[0].status).toBe("mismatch");
    expect(result[0].currentValue).toBe("route1.mx.cloudflare.net");
  });

  it("returns manual status and current value for present manual records", () => {
    const result = compareDnsRecords(
      [{ type: "TXT", name: "mailtrap._domainkey.example.com", value: "Pending Mailtrap DKIM selector", mode: "manual", notes: "DKIM" }],
      [{ id: "dkim-1", type: "TXT", name: "mailtrap._domainkey.example.com", value: "k=rsa; p=actual" }]
    );

    expect(result[0].status).toBe("manual");
    expect(result[0].currentValue).toBe("k=rsa; p=actual");
  });

  it("reports mismatch from record with same priority when multiple records share name and type", () => {
    const result = compareDnsRecords(
      [{ type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82, mode: "required", notes: "MX" }],
      [
        { id: "mx-1", type: "MX", name: "example.com", value: "wrong-priority.mx.cloudflare.net", priority: 10 },
        { id: "mx-2", type: "MX", name: "example.com", value: "wrong-value.mx.cloudflare.net", priority: 82 }
      ]
    );

    expect(result[0].status).toBe("mismatch");
    expect(result[0].currentValue).toBe("wrong-value.mx.cloudflare.net");
  });

  it("returns exact exported DNS record check type", () => {
    const result = compareDnsRecords([], []);
    const typedResult: import("@/lib/dns/compare").DnsRecordCheck[] = result;
    const status: import("@/lib/dns/compare").DnsRecordStatus = "valid";

    expect(typedResult).toEqual([]);
    expect(status).toBe("valid");
  });

  it("maps aggregate status", () => {
    expect(getAggregateDomainStatus([{ status: "valid" }, { status: "manual" }])).toBe("verified");
    expect(getAggregateDomainStatus([{ status: "mismatch" }])).toBe("degraded");
    expect(getAggregateDomainStatus([{ status: "missing" }])).toBe("pending");
  });
});
