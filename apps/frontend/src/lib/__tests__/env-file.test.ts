import { describe, expect, it } from "vitest";
import { parseEnv } from "../env-file";

describe("parseEnv", () => {
  it("parses KEY=value lines, strips export and quotes, skips comments and invalid names", () => {
    const input = [
      "# comment",
      "",
      "export DATABASE_URL=\"postgres://u:p@host/db?sslmode=disable\"",
      "API_KEY='abc=123'",
      "BAD-NAME=nope",
      "no_equals_here",
    ].join("\n");
    expect(parseEnv(input)).toEqual([
      ["DATABASE_URL", "postgres://u:p@host/db?sslmode=disable"],
      ["API_KEY", "abc=123"],
    ]);
  });
});
