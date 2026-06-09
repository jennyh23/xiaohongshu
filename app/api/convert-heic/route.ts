import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Converts an iPhone HEIC/HEIF to JPEG using macOS's built-in `sips`.
 *
 * Sharp's prebuilt libvips ships without an HEVC decoder (patent
 * encumbrance), so HEIC files coming straight off an iPhone (which
 * are HEIF + HEVC) trip it up with "Support for this compression
 * format has not been built in". `sips` is part of macOS and handles
 * every HEIC variant flawlessly. Since this app runs locally on a Mac,
 * it's the cleanest fix.
 */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());

    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "xhs-heic-"));
    const inPath = path.join(tmp, "in.heic");
    const outPath = path.join(tmp, "out.jpg");
    try {
      await fs.writeFile(inPath, buf);
      await runSips(inPath, outPath);
      const jpeg = await fs.readFile(outPath);
      return new NextResponse(jpeg as unknown as BodyInit, {
        status: 200,
        headers: {
          "Content-Type": "image/jpeg",
          "Content-Length": String(jpeg.length),
        },
      });
    } finally {
      // Best-effort cleanup of the temp dir.
      await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "HEIC conversion failed";
    console.error("[api/convert-heic] failed:", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

function runSips(inPath: string, outPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      "sips",
      ["-s", "format", "jpeg", "-s", "formatOptions", "92", inPath, "--out", outPath],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    proc.on("error", (err) =>
      reject(new Error(`sips spawn failed: ${err.message}`)),
    );
    proc.on("exit", (code) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            `sips exited with code ${code}${stderr ? `: ${stderr.trim().slice(0, 200)}` : ""}`,
          ),
        );
    });
  });
}
