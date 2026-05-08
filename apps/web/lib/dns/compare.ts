import type { ExpectedDnsRecord } from "@/lib/dns/records";
import type { DnsRecord } from "@/lib/providers/types";

export type DnsRecordStatus = "valid" | "missing" | "mismatch" | "manual";

export type DnsRecordCheck = ExpectedDnsRecord & {
  currentValue: string | null;
  status: DnsRecordStatus;
};

export function compareDnsRecords(expectedRecords: ExpectedDnsRecord[], actualRecords: DnsRecord[]): DnsRecordCheck[] {
  return expectedRecords.map((expected) => {
    const sameNameAndTypeRecords = actualRecords.filter(
      (actual) => normalize(actual.type) === normalize(expected.type) && normalize(actual.name) === normalize(expected.name)
    );
    const sameNameAndType = sameNameAndTypeRecords[0];

    if (expected.mode === "manual") {
      return { ...expected, currentValue: sameNameAndType?.value ?? null, status: "manual" };
    }

    const validRecord = sameNameAndTypeRecords.find(
      (actual) => priorityMatches(expected, actual) && normalize(actual.value) === normalize(expected.value)
    );

    if (validRecord) {
      return { ...expected, currentValue: validRecord.value, status: "valid" };
    }

    const mismatchedRecord = findMismatchedRecord(expected, sameNameAndTypeRecords);

    if (mismatchedRecord) {
      return { ...expected, currentValue: mismatchedRecord.value, status: "mismatch" };
    }

    return { ...expected, currentValue: null, status: "missing" };
  });
}

export function getAggregateDomainStatus(records: Array<{ status: DnsRecordStatus }>): "pending" | "verified" | "degraded" {
  if (records.some((record) => record.status === "mismatch")) {
    return "degraded";
  }

  if (records.some((record) => record.status === "missing")) {
    return "pending";
  }

  return "verified";
}

function normalize(value: string): string {
  const trimmed = value.trim();
  const unquoted = trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
  const lowercased = unquoted.toLowerCase();

  return lowercased.endsWith(".") ? lowercased.slice(0, -1) : lowercased;
}

function findMismatchedRecord(expected: ExpectedDnsRecord, records: DnsRecord[]): DnsRecord | undefined {
  if ("priority" in expected) {
    return records.find((actual) => actual.priority === expected.priority) ?? records[0];
  }

  return records[0];
}

function priorityMatches(expected: ExpectedDnsRecord, actual: DnsRecord): boolean {
  return !("priority" in expected) || expected.priority === actual.priority;
}
