import { describe, expect, it } from "vitest";
import { getExpectedEmailDnsRecords } from "@/lib/dns/records";

describe("expected email DNS records", () => {
  it("generates Cloudflare Email Routing MX, SPF, DMARC, and manual DKIM records", () => {
    const records = getExpectedEmailDnsRecords("freakyswan.my.id");

    expect(records).toEqual([
      { type: "MX", name: "freakyswan.my.id", value: "route1.mx.cloudflare.net", priority: 82, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
      { type: "MX", name: "freakyswan.my.id", value: "route2.mx.cloudflare.net", priority: 23, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
      { type: "MX", name: "freakyswan.my.id", value: "route3.mx.cloudflare.net", priority: 39, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
      { type: "TXT", name: "freakyswan.my.id", value: "v=spf1 include:_spf.mx.cloudflare.net ~all", mode: "required", notes: "MVP SPF allows Cloudflare Email Routing only" },
      { type: "TXT", name: "_dmarc.freakyswan.my.id", value: "v=DMARC1; p=none; rua=mailto:security@freakyswan.my.id", mode: "required", notes: "Start DMARC at monitoring mode" },
      { type: "TXT", name: "mailtrap._domainkey.freakyswan.my.id", value: "Pending Mailtrap DKIM selector", mode: "manual", notes: "Manual until Mailtrap adapter provides concrete DKIM value" }
    ]);
  });
});
