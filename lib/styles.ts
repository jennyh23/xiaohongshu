import { promises as fs } from "node:fs";
import path from "node:path";

export type Style = {
  name: string;
  label_en: string;
  rulebook: string;
  examples: string[];
};

const STYLES_DIR = path.resolve(process.cwd(), "data/styles");
const INDEX_FILE = path.join(STYLES_DIR, "index.json");

type RawStyleIndex = Record<
  string,
  {
    name: string;
    label_en: string;
    rulebook_file: string;
    examples: string[];
  }
>;

async function readIndex(): Promise<RawStyleIndex> {
  const raw = await fs.readFile(INDEX_FILE, "utf-8");
  return JSON.parse(raw) as RawStyleIndex;
}

export async function listStyles(): Promise<Style[]> {
  const index = await readIndex();
  const out: Style[] = [];
  for (const key of Object.keys(index)) {
    const entry = index[key];
    const rulebookPath = path.join(STYLES_DIR, entry.rulebook_file);
    const rulebook = await fs.readFile(rulebookPath, "utf-8");
    out.push({
      name: entry.name,
      label_en: entry.label_en,
      rulebook,
      examples: entry.examples,
    });
  }
  return out;
}

export async function getStyle(name: string): Promise<Style | null> {
  const index = await readIndex();
  const entry = index[name];
  if (!entry) return null;
  const rulebookPath = path.join(STYLES_DIR, entry.rulebook_file);
  const rulebook = await fs.readFile(rulebookPath, "utf-8");
  return {
    name: entry.name,
    label_en: entry.label_en,
    rulebook,
    examples: entry.examples,
  };
}
