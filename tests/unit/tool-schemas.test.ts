import { describe, expect, it } from "vitest";
import {
  evalJsInputSchema,
  navigateViewInputSchema,
  profileCapabilitiesInputSchema,
  releaseAllInputSchema
} from "../../src/tools/schemas.js";

describe("tool schemas", () => {
  // Each row holds a valid input, so that the refusal can only come from the one changed field.
  it.each([
    {
      name: "a negative page id",
      schema: evalJsInputSchema,
      valid: { pageId: 1, expression: "document.title" },
      change: { pageId: -1 },
      issue: { code: "too_small", path: ["pageId"] }
    },
    {
      name: "a navigation target that is not a URL",
      schema: navigateViewInputSchema,
      valid: { pageId: 1, url: "coui://example/view.html" },
      change: { url: "not a url" },
      issue: { code: "invalid_string", path: ["url"] }
    },
    {
      name: "a page id for the profiling capabilities",
      schema: profileCapabilitiesInputSchema,
      valid: {},
      change: { pageId: 31 },
      issue: { code: "unrecognized_keys", keys: ["pageId"] }
    },
    {
      name: "a page id for the release of all pages",
      schema: releaseAllInputSchema,
      valid: {},
      change: { pageId: 31 },
      issue: { code: "unrecognized_keys", keys: ["pageId"] }
    }
  ])("rejects $name", ({ schema, valid, change, issue }) => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, ...change }).error?.issues).toMatchObject([issue]);
  });
});
