import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { buildSetStyleExpression } from "../../src/tools/css.js";
import { buildQuerySelectorExpression } from "../../src/tools/dom.js";
import { buildClickExpression } from "../../src/tools/events.js";
import { buildImageProbeExpression } from "../../src/tools/resource-probe.js";
import { buildEngineCallExpression, buildEngineDiagnosticsExpression, buildEngineTriggerExpression } from "../../src/tools/runtime.js";
import { jsonToolResult, ToolResultStore } from "../../src/tools/result.js";

describe("generated JavaScript snippets", () => {
  it.each([
    [
      "engine trigger",
      buildEngineTriggerExpression('event"name', ['value"); throw new Error("bad")']),
      ["trigger", 'event"name', 'value"); throw new Error("bad")']
    ],
    ["engine call", buildEngineCallExpression("fn", ['"); location.href="bad']), ["call", "fn", '"); location.href="bad']],
    [
      "style",
      buildSetStyleExpression({ selector: 'body[data-x="quote"]', styles: { content: '"quoted"' } }),
      ["select", 'body[data-x="quote"]', "style", "content", '"quoted"']
    ],
    ["click", buildClickExpression('button[aria-label="Click"]'), ["select", 'button[aria-label="Click"]']]
  ])("passes %s arguments with quotes to the page unchanged", (_name, expression, expected) => {
    const received: unknown[] = [];
    const record = (kind: string) => (...args: unknown[]) => void received.push(kind, ...args);
    const element = { style: { setProperty: record("style") } };
    const select = record("select");

    runInNewContext(expression, {
      engine: { trigger: record("trigger"), call: record("call") },
      document: {
        querySelector: (selector: string) => (select(selector), null),
        querySelectorAll: (selector: string) => (select(selector), [element])
      }
    });

    expect(received).toEqual(expected);
  });

  it("reports which engine and native bridge functions the page has", () => {
    const result = runInNewContext(buildEngineDiagnosticsExpression(), {
      engine: { call: () => undefined },
      SendMessage: () => undefined,
      document: {},
      location: {}
    });

    expect(result).toMatchObject({
      engine: { exists: true, call: { available: true }, trigger: { available: false } },
      nativeBridge: { SendMessage: { available: true }, TriggerEvent: { available: false } }
    });
  });

  it.each([
    ["query", buildQuerySelectorExpression({ selector: "body", includeComputedStyle: true }), []],
    ["style", buildSetStyleExpression({ selector: "body", styles: { outline: "1px solid red" } }), []],
    ["click", buildClickExpression("body"), []],
    ["engine diagnostics", buildEngineDiagnosticsExpression(), []],
    ["image probe", buildImageProbeExpression("coui://example/icon.png", 2500), ["async", "=>"]]
  ])("keeps the %s snippet free of syntax that older Coherent WebKit does not support", (_name, snippet, alsoForbidden) => {
    for (const syntax of ["Object.fromEntries", "Array.from", "...", ...alsoForbidden]) {
      expect(snippet).not.toContain(syntax);
    }
  });

  it("keeps oversized JSON tool results parseable", () => {
    const result = jsonToolResult({ value: "x".repeat(200) }, 50);
    const text = result.content[0]?.type === "text" ? result.content[0].text : "";
    expect(JSON.parse(text)).toMatchObject({
      truncated: true,
      maxTextBytes: 50
    });
  });

  it("caches oversized JSON tool results with read and search affordances", () => {
    const store = new ToolResultStore();
    const result = jsonToolResult(
      {
        value: `alpha ${"x".repeat(200)} omega`
      },
      1000,
      {
        resultStore: store,
        inlineMaxBytes: 80,
        previewBytes: 30
      }
    );
    const text = result.content[0]?.type === "text" ? result.content[0].text : "";
    const payload = JSON.parse(text);

    expect(payload).toMatchObject({
      partial: true,
      originalBytes: expect.any(Number),
      next: {
        read: {
          tool: "coherentgt_result_read"
        },
        search: {
          tool: "coherentgt_result_search"
        }
      }
    });
    expect(payload.resultId).toMatch(/^result_/);

    expect(store.read({ resultId: payload.resultId, offsetBytes: payload.previewBytes, maxBytes: 40 })).toMatchObject({
      resultId: payload.resultId,
      totalBytes: payload.originalBytes,
      returnedBytes: expect.any(Number)
    });

    expect(
      store.search({
        resultId: payload.resultId,
        query: "omega",
        maxMatches: 5,
        contextChars: 20
      })
    ).toMatchObject({
      resultId: payload.resultId,
      returnedMatches: 1,
      matches: [
        {
          matchText: "omega"
        }
      ]
    });
  });
});
