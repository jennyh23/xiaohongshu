import { NextResponse } from "next/server";
import sharp from "sharp";
import { getStyle } from "@/lib/styles";
import {
  generateXhsCaption,
  type ImageInput,
} from "@/lib/claude";
import { composeAll, defaultMode } from "@/lib/compose";

export const runtime = "nodejs";
export const maxDuration = 60;

// Vision payload: 768px long-edge JPEG. Scene understanding quality
// is identical to 1024px at this size for our task (Claude tokenizes
// vision in ~256px tiles, so 768px = 3×3 tiles vs 1024px = 4×4 — ~40%
// fewer vision tokens per image, no caption-quality loss).
const VISION_LONG_EDGE = 768;
const VISION_JPEG_QUALITY = 80;

async function toVisionPayload(buf: Buffer): Promise<{
  base64: string;
  media_type: "image/jpeg";
}> {
  const small = await sharp(buf)
    .rotate()
    .resize({
      width: VISION_LONG_EDGE,
      height: VISION_LONG_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: VISION_JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
  return { base64: small.toString("base64"), media_type: "image/jpeg" };
}

export async function POST(request: Request) {
  try {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Expected multipart form data" },
        { status: 400 },
      );
    }

    const styleName = String(form.get("style") ?? "travel");
    const notesRaw = String(form.get("notes") ?? "[]");
    let notes: string[] = [];
    try {
      const parsed = JSON.parse(notesRaw);
      if (Array.isArray(parsed)) notes = parsed.map((n) => String(n ?? ""));
    } catch {
      /* keep empty */
    }

    const files = form
      .getAll("photos")
      .filter((v): v is File => v instanceof File);
    if (files.length === 0) {
      return NextResponse.json({ error: "No photos uploaded" }, { status: 400 });
    }

    const style = await getStyle(styleName);
    if (!style) {
      return NextResponse.json(
        { error: `Style "${styleName}" not found` },
        { status: 404 },
      );
    }

    // Read every photo into a buffer once. For Claude we re-encode each
    // photo as a 1024px JPEG so the vision payload stays well under
    // Anthropic's per-request size cap. The original buffer is kept for
    // sharp composition (full resolution still feeds the XHS-ready cover).
    const buffers: Buffer[] = [];
    for (const f of files) {
      buffers.push(Buffer.from(await f.arrayBuffer()));
    }

    const visionImages = await Promise.all(
      buffers.map(async (buf, i) => {
        const small = await toVisionPayload(buf);
        const image: ImageInput = {
          base64: small.base64,
          media_type: small.media_type,
          note: notes[i] ?? "",
        };
        return image;
      }),
    );

    const [post, compositions] = await Promise.all([
      generateXhsCaption({ style, images: visionImages }),
      composeAll(buffers.map((buffer) => ({ buffer }))),
    ]);

    const toDataUrl = (b: Buffer) =>
      `data:image/jpeg;base64,${b.toString("base64")}`;

    return NextResponse.json({
      post: {
        title: post.title,
        body: post.body,
        hashtags: post.hashtags,
        layout: post.layout,
        defaultMode: defaultMode(buffers.length),
        compositions: {
          carousel: compositions.carousel.map(toDataUrl),
          grid: compositions.grid?.map(toDataUrl),
        },
      },
    });
  } catch (e: unknown) {
    // Always return JSON so the client never trips on `res.json()` of an
    // empty body. Surface upstream error text when we have it.
    const msg =
      e instanceof Error ? e.message : "Generation failed unexpectedly";
    console.error("[api/generate] failed:", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
