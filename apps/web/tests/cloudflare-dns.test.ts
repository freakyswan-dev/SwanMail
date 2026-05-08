import { describe, expect, it, vi } from "vitest";
import { CloudflareDnsProvider, getCloudflareConfig } from "@/lib/dns/cloudflare";

const apiResponse = {
  success: true,
  result: [
    { id: "1", type: "MX", name: "example.com", content: "route1.mx.cloudflare.net", priority: 82 },
    { id: "2", type: "TXT", name: "example.com", content: "v=spf1 include:_spf.mx.cloudflare.net ~all" }
  ]
};

describe("Cloudflare DNS provider", () => {
  it("reports missing config", () => {
    expect(getCloudflareConfig({})).toEqual({ configured: false, token: null, zoneId: null });
  });

  it("reads Cloudflare config from environment values", () => {
    expect(getCloudflareConfig({ CLOUDFLARE_API_TOKEN: "token", CLOUDFLARE_ZONE_ID: "zone" })).toEqual({
      configured: true,
      token: "token",
      zoneId: "zone"
    });
  });

  it("maps Cloudflare DNS records", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => apiResponse });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(provider.getRecords("example.com")).resolves.toEqual([
      { id: "1", type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82 },
      { id: "2", type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all", priority: undefined }
    ]);

    expect(fetcher).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/zones/zone/dns_records?name=example.com",
      { headers: { Authorization: "Bearer token" } }
    );
  });

  it("rejects getRecords when Cloudflare returns HTTP failure", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, json: async () => apiResponse });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(provider.getRecords("example.com")).rejects.toThrow("Cloudflare DNS records request failed");
  });

  it("rejects getRecords when Cloudflare returns success false", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, errors: [{ message: "Zone invalid" }], result: [] })
    });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(provider.getRecords("example.com")).rejects.toThrow("Zone invalid");
  });

  it("returns pending invalid records when verifying email records", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => apiResponse });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(provider.verifyEmailRecords("example.com")).resolves.toEqual({
      domain: "example.com",
      status: "pending",
      records: [
        { type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", valid: false },
        { type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all", valid: false }
      ]
    });
  });

  it("creates Cloudflare DNS records", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, result: [] }) });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await provider.createRecord({ type: "MX", name: "example.com", value: "route1.mx.cloudflare.net", priority: 82 });

    expect(fetcher).toHaveBeenCalledWith("https://api.cloudflare.com/client/v4/zones/zone/dns_records", {
      method: "POST",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: JSON.stringify({ type: "MX", name: "example.com", content: "route1.mx.cloudflare.net", priority: 82 })
    });
  });

  it("rejects createRecord when Cloudflare returns HTTP failure", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ success: true, result: [] }) });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(
      provider.createRecord({ type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all" })
    ).rejects.toThrow("Cloudflare DNS record creation failed");
  });

  it("rejects createRecord when Cloudflare returns success false", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, errors: [{ message: "Record invalid" }], result: [] })
    });
    const provider = new CloudflareDnsProvider({ token: "token", zoneId: "zone", fetcher });

    await expect(
      provider.createRecord({ type: "TXT", name: "example.com", value: "v=spf1 include:_spf.mx.cloudflare.net ~all" })
    ).rejects.toThrow("Record invalid");
  });
});
