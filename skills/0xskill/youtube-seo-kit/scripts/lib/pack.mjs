// Reads the fields of a finished pack out of its Markdown: what is checked is what gets pasted.
// A field is a fenced block whose info string names it, so headings can be in any language.

const FENCE = /^```([a-z-]+)[ \t]*\n([\s\S]*?)\n?^```[ \t]*$/gm;

export const FIELDS = {
  title: "title",
  otherTitles: "other-titles",
  description: "description",
  tags: "tags",
  pinnedComment: "pinned-comment",
  searchPhrases: "search-phrases",
  uncheckedPhrases: "unchecked-phrases",
};

const lines = (block) =>
  (block ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** The pack's fields; a block that is missing is undefined, a list that is missing is empty. */
export function parsePack(markdown) {
  const blocks = new Map(
    [...markdown.replace(/\r\n/g, "\n").matchAll(FENCE)].map(([, name, body]) => [name, body]),
  );
  return {
    title: blocks.get(FIELDS.title)?.trim(),
    otherTitles: lines(blocks.get(FIELDS.otherTitles)),
    description: blocks.get(FIELDS.description),
    tags: blocks
      .get(FIELDS.tags)
      ?.split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    pinnedComment: blocks.get(FIELDS.pinnedComment),
    searchPhrases: lines(blocks.get(FIELDS.searchPhrases)),
    uncheckedPhrases: lines(blocks.get(FIELDS.uncheckedPhrases)),
  };
}
