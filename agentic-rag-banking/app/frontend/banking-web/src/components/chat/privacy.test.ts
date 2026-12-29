import { describe, expect, it } from "vitest";
import { redactChatText } from "./privacy";

describe("browser privacy before history or transport", () => {
  it.each([
    ["4111 1111 1111 1111", "**** **** **** 1111"],
    ["3782 822463 10005", "**** **** **** 0005"],
    ["person@example.com", "[REDACTED_EMAIL]"],
    ["555-123-4567", "[REDACTED_PHONE]"],
    ["123-45-6789", "[REDACTED_GOVERNMENT_ID]"],
    ["Bearer " + "a".repeat(200), "[REDACTED_CREDENTIAL]"],
    ["password=not-a-real-password", "password=[REDACTED_CREDENTIAL]"],
    ["account 100001 USD 120.00 2026-12-26", "account 100001 USD 120.00 2026-12-26"],
    ["**** **** **** 1111", "**** **** **** 1111"],
  ])("minimizes %s without corrupting banking data", (input, expected) => {
    expect(redactChatText(input)).toBe(expected);
    expect(redactChatText(expected)).toBe(expected);
  });
});

it.each([
  ['{"street":"123 Private Street","first_name":"PrivatePerson"}', "PrivatePerson"],
  ['{"refresh_token":"private-refresh-token"}', "private-refresh-token"],
  ["-----BEGIN PRIVATE KEY-----\nprivate-material\n-----END PRIVATE KEY-----", "private-material"],
  ["my address is 123 Private Street", "Private Street"],
])("minimizes structured and contextual private data before browser history", (input, privateValue) => {
  const safe = redactChatText(input);
  expect(safe).not.toContain(privateValue);
  expect(redactChatText(safe)).toBe(safe);
});
