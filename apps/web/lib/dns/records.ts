export type ExpectedDnsRecord =
  | {
      type: "MX";
      name: string;
      value: string;
      priority: number;
      mode: "required";
      notes: string;
    }
  | {
      type: "TXT";
      name: string;
      value: string;
      mode: "required" | "manual";
      notes: string;
    };

export function getExpectedEmailDnsRecords(domain: string): ExpectedDnsRecord[] {
  const normalizedDomain = domain.toLowerCase();

  return [
    { type: "MX", name: normalizedDomain, value: "route1.mx.cloudflare.net", priority: 82, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
    { type: "MX", name: normalizedDomain, value: "route2.mx.cloudflare.net", priority: 23, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
    { type: "MX", name: normalizedDomain, value: "route3.mx.cloudflare.net", priority: 39, mode: "required", notes: "Cloudflare Email Routing inbound MX" },
    { type: "TXT", name: normalizedDomain, value: "v=spf1 include:_spf.mx.cloudflare.net ~all", mode: "required", notes: "MVP SPF allows Cloudflare Email Routing only" },
    { type: "TXT", name: `_dmarc.${normalizedDomain}`, value: `v=DMARC1; p=none; rua=mailto:security@${normalizedDomain}`, mode: "required", notes: "Start DMARC at monitoring mode" },
    { type: "TXT", name: `mailtrap._domainkey.${normalizedDomain}`, value: "Pending Mailtrap DKIM selector", mode: "manual", notes: "Manual until Mailtrap adapter provides concrete DKIM value" }
  ];
}
