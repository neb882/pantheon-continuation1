import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");
const sourcePath = path.join(projectRoot, "src", "story.ts");
const outputPath = path.join(projectRoot, "azure-speech-studio-chapters.txt");

const source = await readFile(sourcePath, "utf8");
const openingMarker = "String.raw`";
const markdownStart = source.indexOf(openingMarker);
const markdownEnd = source.lastIndexOf("`;");

if (markdownStart === -1 || markdownEnd === -1 || markdownEnd <= markdownStart) {
  throw new Error("Could not find storyMarkdown in src/story.ts.");
}

const markdown = source
  .slice(markdownStart + openingMarker.length, markdownEnd)
  .replace(/\r\n/g, "\n");

const chapterPattern = /^## (\d+)\. ([^\n]+)$/gm;
const chapters = [...markdown.matchAll(chapterPattern)];
const afterwordStart = markdown.search(/^## Afterword$/m);
const notesStart = markdown.search(/^## Canon and science grounding$/m);
const numberWords = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
];

if (
  chapters.length !== numberWords.length ||
  afterwordStart === -1 ||
  notesStart === -1
) {
  throw new Error(
    `Expected ${numberWords.length} chapters, an afterword, and a science-notes section; found ${chapters.length} chapters.`,
  );
}

const sections = chapters.map((chapter, index) => {
  const chapterNumber = Number(chapter[1]);
  const title = chapter[2].trim();
  const bodyStart = chapter.index + chapter[0].length;
  const bodyEnd = chapters[index + 1]?.index ?? afterwordStart;
  const body = markdown
    .slice(bodyStart, bodyEnd)
    .replace(/^\s*---\s*$/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (chapterNumber !== index || !numberWords[chapterNumber]) {
    throw new Error(`Unexpected chapter number: ${chapter[1]}.`);
  }

  return `Chapter ${numberWords[chapterNumber]}\n${title}\n\n${body}`;
});

await writeFile(outputPath, `\uFEFF${sections.join("\n\n\n\n")}\n`, "utf8");

for (const [index, section] of sections.entries()) {
  console.log(`Chapter ${numberWords[index]}: ${section.length.toLocaleString()} characters`);
}
console.log(`Created ${outputPath}`);
