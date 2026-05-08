"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth/session";
import { createAuditLog } from "@/lib/audit";
import { CloudflareDnsProvider, getCloudflareConfig } from "@/lib/dns/cloudflare";
import { applyMissingDnsRecords, getDomainDnsHealth } from "@/lib/dns/service";
import { domainInputSchema } from "@/lib/validation/schemas";

function getConfiguredCloudflareProvider() {
  const config = getCloudflareConfig();

  if (!config.configured || !config.token || !config.zoneId) {
    return null;
  }

  return new CloudflareDnsProvider({ token: config.token, zoneId: config.zoneId });
}

export async function createDomainAction(formData: FormData) {
  const session = await requireOwner();
  const input = domainInputSchema.parse({ domain: String(formData.get("domain") ?? "") });

  const domain = await prisma.domain.upsert({
    where: { domain: input.domain },
    update: { provider: "cloudflare" },
    create: { domain: input.domain, provider: "cloudflare" }
  });

  await createAuditLog(prisma, {
    actorUserId: session.userId,
    action: "domain.create",
    resourceType: "domain",
    resourceId: domain.id,
    metadata: { domain: domain.domain }
  });

  revalidatePath("/dashboard/domains");
}

export async function checkDomainDnsAction(formData: FormData) {
  const session = await requireOwner();
  const id = String(formData.get("id") ?? "");
  const domain = await prisma.domain.findUniqueOrThrow({ where: { id } });
  const provider = getConfiguredCloudflareProvider();

  if (!provider) {
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_check_failed",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, reason: "cloudflare_not_configured" }
    });
    revalidatePath("/dashboard/domains");
    return;
  }

  try {
    const health = await getDomainDnsHealth(domain.domain, provider);
    await prisma.domain.update({
      where: { id: domain.id },
      data: { status: health.status, verificationRecords: health.records }
    });
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_check",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, status: health.status }
    });
  } catch (error) {
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_check_failed",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, reason: error instanceof Error ? error.message : String(error) }
    });
  }

  revalidatePath("/dashboard/domains");
}

export async function applyDomainDnsFixesAction(formData: FormData) {
  const session = await requireOwner();
  const id = String(formData.get("id") ?? "");
  const domain = await prisma.domain.findUniqueOrThrow({ where: { id } });
  const provider = getConfiguredCloudflareProvider();

  if (!provider) {
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_apply_failed",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, reason: "cloudflare_not_configured" }
    });
    revalidatePath("/dashboard/domains");
    return;
  }

  try {
    const result = await applyMissingDnsRecords(domain.domain, provider);
    const health = await getDomainDnsHealth(domain.domain, provider);
    await prisma.domain.update({
      where: { id: domain.id },
      data: { status: health.status, verificationRecords: health.records }
    });
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_apply",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, created: result.created, status: health.status }
    });
  } catch (error) {
    await createAuditLog(prisma, {
      actorUserId: session.userId,
      action: "domain.dns_apply_failed",
      resourceType: "domain",
      resourceId: domain.id,
      metadata: { domain: domain.domain, reason: error instanceof Error ? error.message : String(error) }
    });
  }

  revalidatePath("/dashboard/domains");
}
