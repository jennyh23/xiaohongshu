import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";
export const maxDuration = 30;

// Tiny Haiku call — purely for converting a Mandarin XHS caption back to
// English so the user can read it. ~$0.0005 per call.
const MODEL = "claude-haiku-4-5";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

type Body = {
  title?: string;
  body?: string;
  hashtags?: string[];
};

const TOOL_NAME = "emit_translation";
const TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description: "Emit an English translation of the Mandarin XHS post.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "English translation of the title." },
      body: {
        type: "string",
        description:
          "English translation of the body. Preserve the original line breaks / blank lines / emoji placement so the structure mirrors the Chinese.",
      },
      hashtags: {
        type: "array",
        items: { type: "string" },
        description:
          "Plain-English equivalents of the hashtags. Keep the # prefix. Romanize proper nouns where they don't have a clean English name.",
      },
    },
    required: ["title", "body", "hashtags"],
  },
};

export async function POST(request: Request) {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: "ANTHROPIC_API_KEY is not set" },
        { status: 500 },
      );
    }
    const data = (await request.json()) as Body;
    const title = String(data.title ?? "");
    const body = String(data.body ?? "");
    const hashtags = Array.isArray(data.hashtags)
      ? data.hashtags.map((t) => String(t))
      : [];
    if (!title && !body) {
      return NextResponse.json(
        { error: "Nothing to translate" },
        { status: 400 },
      );
    }

    const userMessage = [
      "Translate this Xiaohongshu post from Mandarin to English. Keep the casual influencer tone — don't make it sound formal. Preserve emojis and line structure exactly.",
      "",
      `<title>${title}</title>`,
      "",
      `<body>${body}</body>`,
      "",
      `<hashtags>${hashtags.join(" ")}</hashtags>`,
    ].join("\n");

    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      tools: [TOOL],
      tool_choice: { type: "tool", name: TOOL_NAME },
      messages: [{ role: "user", content: userMessage }],
    });

    const toolUse = msg.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    if (!toolUse) {
      return NextResponse.json(
        { error: "Translation tool returned nothing" },
        { status: 500 },
      );
    }
    const out = toolUse.input as {
      title: string;
      body: string;
      hashtags: string[];
    };
    return NextResponse.json({ translation: out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Translation failed";
    console.error("[api/translate] failed:", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
