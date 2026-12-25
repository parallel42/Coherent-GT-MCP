import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { buildImageProbeExpression, imageProbeVerdict, summarizeResourceProbe } from "../../src/tools/resource-probe.js";

describe("resource probe", () => {
  it("reports loaded resource content length and MIME metadata", () => {
    expect(
      summarizeResourceProbe({
        url: "coui://example/assets/icon.png",
        resource: { url: "coui://example/assets/icon.png", type: "Image", mimeType: "image/png" },
        content: { content: "abcd", base64Encoded: true },
        network: { status: 200, encodedDataLength: 1234 }
      })
    ).toEqual({
      url: "coui://example/assets/icon.png",
      foundInResourceTree: true,
      type: "Image",
      mimeType: "image/png",
      byteLength: 3,
      base64Encoded: true,
      network: { status: 200, encodedDataLength: 1234 },
      warnings: []
    });
  });

  it.each([
    ["onload", "decoded"],
    ["onerror", "decode-failed"]
  ] as const)("runs the image probe in the page and reports %s as %s", async (event, verdict) => {
    class Image {
      naturalWidth = 16;
      naturalHeight = 16;
      onload = () => {};
      onerror = () => {};
      set src(url: string) {
        expect(url).toBe("coui://example/assets/icon.png");
        this[event]();
      }
    }

    const value = await runInNewContext(buildImageProbeExpression("coui://example/assets/icon.png", 2500), {
      Image,
      setTimeout: () => 0
    });
    expect(imageProbeVerdict({ value })).toBe(verdict);
  });

  it("classifies image probe outcomes", () => {
    expect(imageProbeVerdict({ likelyCause: "main-thread-busy" })).toBe("main-thread-busy");
    expect(imageProbeVerdict({ value: { loaded: true, naturalWidth: 16, naturalHeight: 16 } })).toBe("decoded");
    expect(imageProbeVerdict({ value: { loaded: false, error: "image load failed" } })).toBe("decode-failed");
  });
});
