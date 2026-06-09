import Anthropic from "@anthropic-ai/sdk";
import type { Style } from "@/lib/styles";

export type ImageInput = {
  base64: string;
  media_type: "image/jpeg" | "image/png" | "image/webp";
  note: string;
};

export type GeneratedPost = {
  title: string;
  body: string;
  hashtags: string[];
  layout: "grid-2x2" | "carousel" | "hero" | "side-by-side" | "one-plus-two";
};

// Claude Sonnet 4.6. Both the rulebook AND the few-shot examples are
// cached so repeat generations on the same style only pay $0.30/M for
// most of the input. Output is also capped to 1500 tokens since XHS
// captions never run close to 3K. tool_use guarantees valid JSON.
//
//   first call (no cache):  ~16K input + ~1.5K output  ≈  $0.060
//   cached follow-up calls:  ~6K live + ~10K cached     ≈  $0.030
const MODEL = "claude-sonnet-4-6";
const MAX_OUTPUT_TOKENS = 1500;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const TOOL_NAME = "emit_xhs_post";
const TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    "Emit the final Xiaohongshu post in Mandarin. Title includes a country flag emoji and content angle. Body has blank lines between sections and emojis as section labels — do not include hashtags here. Hashtags are returned separately.",
  input_schema: {
    type: "object",
    properties: {
      title: {
        type: "string",
        description:
          "The post title in Mandarin, opening with the country flag emoji and the destination + content angle (e.g. 攻略 / 机位 / 一日游).",
      },
      body: {
        type: "string",
        description:
          "The full caption body in Mandarin. Use blank lines between sections. Emojis are section labels. No hashtags.",
      },
      hashtags: {
        type: "array",
        items: { type: "string" },
        description:
          "8-12 hashtags following the rulebook's 5-bucket formula: broad type, exact location, destination-specific, region/nearby, audience/lifestyle. Each starts with #.",
      },
      layout: {
        type: "string",
        enum: ["grid-2x2", "carousel", "hero", "side-by-side", "one-plus-two"],
        description:
          "Suggested cover layout for the photo grid based on the post type.",
      },
    },
    required: ["title", "body", "hashtags", "layout"],
  },
};

export async function generateXhsCaption(args: {
  style: Style;
  images: ImageInput[];
}): Promise<GeneratedPost> {
  const { style, images } = args;
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  // User message: per-photo header + image bytes. Sequential order = beat order.
  const content: Anthropic.ContentBlockParam[] = [
    {
      type: "text",
      text: `Here are ${images.length} photo${
        images.length === 1 ? "" : "s"
      } for the post, in order. The English notes describe what each photo IS or what happened there — translate them into native Mandarin (not literal), then weave them into the caption following the rulebook structure.`,
    },
  ];
  images.forEach((img, i) => {
    content.push({
      type: "text",
      text: `\nPhoto ${i + 1}${
        img.note ? ` — note: "${img.note}"` : " — note: (none)"
      }`,
    });
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: img.media_type,
        data: img.base64,
      },
    });
  });
  content.push({
    type: "text",
    text: `\n\nWrite ONE new Mandarin caption for the photos above. Follow the rulebook structure end-to-end. Use the English notes I gave you (in photo order) as the section content.

Emoji theming — IMPORTANT:
Look at the photos and pick emojis that match what's actually in them, not just the country flag.
- Disneyland / Disney castle → 🏰 🐭 ✨ (alongside the country flag)
- Beach / coast → 🌊 ⛱️ 🐚
- Mountain / hike → 🏔️ 🥾 🌲
- Hot pot / dim sum / Asian food → 🍲 🥟 🥢
- Cafe / coffee → ☕️ 🥐
- Theme park / amusement → 🎡 🎢 🪄
- Museum / gallery → 🖼️ 🏛️
- Shopping street → 🛍️ 👜
- Train / Shinkansen → 🚄
- Cherry blossom / sakura → 🌸
- Autumn leaves → 🍁
Use themed emojis in BOTH the title (next to the country flag) AND as section labels where they fit naturally. Don't overload — pick 1-2 themed emojis max so the post still reads cleanly.

Call the ${TOOL_NAME} tool with the structured output.`,
  });

  // System: rulebook + few-shot examples — both cached so repeat
  // generations on the same style cost ~90% less on these tokens.
  const fewShot = style.examples
    .map((ex, i) => `<example index="${i + 1}">\n${ex}\n</example>`)
    .join("\n\n");

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: MAX_OUTPUT_TOKENS,
    system: [
      {
        type: "text",
        text: style.rulebook,
        cache_control: { type: "ephemeral" },
      },
      {
        type: "text",
        text: `Reference captions in this exact style — same cadence, emoji-as-label discipline, hashtag pattern, native phrasing:\n\n${fewShot}`,
        cache_control: { type: "ephemeral" },
      },
    ],
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [{ role: "user", content }],
  });

  // Find the tool_use block — guaranteed by tool_choice above.
  const toolUse = msg.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
  );
  if (!toolUse) {
    throw new Error("Model did not call the tool");
  }
  const out = toolUse.input as GeneratedPost;
  if (!out.title || !out.body || !Array.isArray(out.hashtags)) {
    throw new Error("Tool output missing required fields");
  }
  return out;
}
