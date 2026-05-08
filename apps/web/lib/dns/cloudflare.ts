import type { DnsProvider, DnsRecord, DomainVerificationResult } from "@/lib/providers/types";

type CloudflareRecord = {
  id: string;
  type: string;
  name: string;
  content: string;
  priority?: number;
};

type CloudflareResponse = {
  success: boolean;
  result: CloudflareRecord[];
  errors?: Array<{ message?: string }>;
};

type Fetcher = (input: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<CloudflareResponse> }>;

type CloudflareProviderOptions = {
  token: string;
  zoneId: string;
  fetcher?: Fetcher;
};

type CloudflareConfigEnv = {
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ZONE_ID?: string;
};

export function getCloudflareConfig(env?: CloudflareConfigEnv): { configured: boolean; token: string | null; zoneId: string | null } {
  const source = env ?? process.env;
  const token = source.CLOUDFLARE_API_TOKEN ?? null;
  const zoneId = source.CLOUDFLARE_ZONE_ID ?? null;

  return { configured: Boolean(token && zoneId), token, zoneId };
}

export class CloudflareDnsProvider implements DnsProvider {
  private readonly token: string;
  private readonly zoneId: string;
  private readonly fetcher: Fetcher;

  constructor(options: CloudflareProviderOptions) {
    this.token = options.token;
    this.zoneId = options.zoneId;
    this.fetcher = options.fetcher ?? fetch;
  }

  async getRecords(domain: string): Promise<DnsRecord[]> {
    const response = await this.fetcher(
      `https://api.cloudflare.com/client/v4/zones/${this.zoneId}/dns_records?name=${encodeURIComponent(domain)}`,
      { headers: { Authorization: `Bearer ${this.token}` } }
    );

    if (!response.ok) {
      throw new Error("Cloudflare DNS records request failed");
    }

    const body = await response.json();

    if (!body.success) {
      throw new Error(body.errors?.[0]?.message ?? "Cloudflare DNS records response failed");
    }

    return body.result.map((record) => ({
      id: record.id,
      type: record.type,
      name: record.name,
      value: record.content,
      priority: record.priority
    }));
  }

  async verifyEmailRecords(domain: string): Promise<DomainVerificationResult> {
    const records = await this.getRecords(domain);

    return {
      domain,
      status: "pending",
      records: records.map((record) => ({
        type: record.type,
        name: record.name,
        value: record.value,
        valid: false
      }))
    };
  }

  async createRecord(record: DnsRecord): Promise<void> {
    const response = await this.fetcher(`https://api.cloudflare.com/client/v4/zones/${this.zoneId}/dns_records`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: record.type, name: record.name, content: record.value, priority: record.priority })
    });

    if (!response.ok) {
      throw new Error("Cloudflare DNS record creation failed");
    }

    const body = await response.json();

    if (!body.success) {
      throw new Error(body.errors?.[0]?.message ?? "Cloudflare DNS record creation failed");
    }
  }
}
