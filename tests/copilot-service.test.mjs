import assert from "node:assert/strict";
import test from "node:test";
import { parseRoutine } from "../lib/copilot.ts";
import { answerCopilot, parseQuery } from "../lib/copilot-service.ts";

const query = {
  task: "extract",
  text: "Park walk at 5 pm for 30 minutes",
  lang: "English",
};
const draft = {
  title: "Park walk",
  start: 1020,
  duration: 30,
  outside: 30,
  fixed: false,
};
function mockReply(payload, finishReason = "STOP") {
  return async () =>
    Response.json({
      candidates: [
        {
          finishReason,
          content: { parts: [{ text: JSON.stringify(payload) }] },
        },
      ],
    });
}
test("missing credentials select the labeled local provider without a network request", async () => {
  const result = await answerCopilot(query, {
    fetcher: () => assert.fail("unexpected network call"),
  });
  assert.deepEqual(result, { draft, provider: "Local rules" });
});
test("a completed provider draft exposes only the reviewed fields", async () => {
  const result = await answerCopilot(query, {
    key: "test-fixture",
    fetcher: mockReply({ ...draft, complete: true, extra: "unused" }),
  });
  assert.deepEqual(result, { draft, provider: "Gemini" });
});
test("an explicitly incomplete provider draft requires clarification", async () => {
  const result = await answerCopilot(query, {
    key: "test-fixture",
    fetcher: mockReply({ complete: false }),
  });
  assert.deepEqual(result, { draft: null, provider: "Gemini" });
});
for (const [label, fetcher] of [
  ["omitted completion flag", mockReply(draft)],
  [
    "out-of-range duration",
    mockReply({ ...draft, complete: true, duration: 2000 }),
  ],
  [
    "unfinished generation",
    mockReply({ ...draft, complete: true }, "MAX_TOKENS"),
  ],
  ["provider outage", async () => new Response(null, { status: 503 })],
  ["unreadable JSON", async () => new Response("invalid")],
])
  test("local fallback handles " + label, async () => {
    assert.deepEqual(
      await answerCopilot(query, { key: "test-fixture", fetcher }),
      { draft, provider: "Local rules · provider unavailable" },
    );
  });
test("explanations accept only reviewed topics", async () => {
  const explain = {
    ...query,
    task: "explain",
    text: "How is exposure estimated?",
  };
  assert.deepEqual(
    await answerCopilot(explain, {
      key: "test-fixture",
      fetcher: mockReply({ topic: "impact", secondary: "plan" }),
    }),
    { topic: "impact", secondary: "plan", provider: "Gemini" },
  );
  assert.equal(
    (
      await answerCopilot(explain, {
        key: "test-fixture",
        fetcher: mockReply({ topic: "other", secondary: "plan" }),
      })
    ).provider,
    "Local rules · provider unavailable",
  );
});
test("invalid tasks, languages and oversized text are rejected at the API boundary", () => {
  for (const candidate of [
    null,
    [],
    { ...query, text: " " },
    { ...query, text: "x".repeat(951) },
    { ...query, task: "approve" },
    { ...query, lang: ["English"] },
  ]) {
    assert.equal(parseQuery(candidate), null);
  }
  assert.deepEqual(
    parseQuery({ ...query, text: "  " + query.text + "  " }),
    query,
  );
});
test("multiple start times or durations require clarification", () => {
  for (const text of [
    "Walk at 5 pm or 6 pm for 30 minutes",
    "Walk at 17:00 for 20 minutes or 30 minutes",
    "Walk at 5 pm for 2.5 minutes",
  ])
    assert.equal(parseRoutine(text), null);
  assert.equal(parseRoutine("Walk at 12:05 am for 5 minutes").start, 5);
});
