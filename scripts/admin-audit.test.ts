import { expect, test } from "bun:test";
import { auditActorLabel } from "../src/lib/admin-audit";

test("automated audit events with no actor are System in list and details", () => {
  expect(auditActorLabel(null, null)).toBe("System");
  expect(auditActorLabel(null, null, false)).toBe("System");
});
test("user audit events prefer email and preserve full identity in details", () => {
  expect(auditActorLabel("12345678-1234-1234-1234-123456789012", "admin@example.test")).toBe("admin@example.test");
  expect(auditActorLabel("12345678-1234-1234-1234-123456789012", null)).toBe("12345678");
  expect(auditActorLabel("12345678-1234-1234-1234-123456789012", null, false)).toBe("12345678-1234-1234-1234-123456789012");
});