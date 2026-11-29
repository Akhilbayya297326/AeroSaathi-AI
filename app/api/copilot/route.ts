import { input, limited } from "../../../lib/api-guard";
import { answerCopilot, parseQuery } from "../../../lib/copilot-service";

export async function POST(request: Request) {
  if (limited(request, "copilot", 15)) {
    return Response.json(
      { error: "Please try again in a minute." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }
  let query;
  try {
    query = parseQuery(await input(request));
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!query)
    return Response.json(
      { error: "Check the question and language." },
      { status: 400 },
    );
  return Response.json(
    await answerCopilot(query, {
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
    }),
  );
}
