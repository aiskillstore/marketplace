// What Instagram allows in a caption, and what a caption or a closing slide asks for.
// The same file ships in instagram-carousel-builder and instagram-content-calendar: change both.

const MAX_CAPTION = 2200;
const MAX_HASHTAGS = 5;
const MAX_MENTIONS = 20;
const FIRST_LINE = 125; // Instagram folds the caption at about this length

// English only: in other languages the writer has to count the requests.
const ASKS = {
  save: /\bsave (?:this|it|these|for)\b/i,
  share: /\b(?:share|send|forward) (?:this|it|these)\b|\bshare with\b|\btag (?:a|your|someone|the)\b/i,
  follow: /\bfollow (?:@|us\b|me\b|for\b|along\b)/i,
  comment: /\bcomment (?:below|with|your|and|how|which|what|if|[“"'])|\bin the comments\b|\b(?:tell|show) us below\b|\bleave (?:it|them|a comment|yours) below\b|\btell (?:us|me) (?:below|which|what|your|in)\b/i,
  message: /\b(?:dm|message|email) (?:us|me|@|[“"'])/i,
  link: /\blink(?:'s|’s| is)? in (?:our |my |the )?bio\b|\bvisit (?:us|our)\b|\b(?:shop|order|buy) (?:now|today|yours)\b|\bbook (?:a|your) (?:call|demo|spot|place)\b|\bstart (?:your|a) (?:free )?trial\b/i,
};

/** The different kinds of request in a text, such as ["save", "follow"]. */
export const asksIn = (text) => Object.keys(ASKS).filter((kind) => ASKS[kind].test(text));

/** Everything wrong with a caption, one plain sentence each. */
export function captionProblems(caption) {
  const text = caption.trim();
  if (!text) return ["is empty"];
  const length = [...text].length;
  const firstLine = [...text.split("\n")[0]].length;
  const hashtags = (text.match(/(?<![\p{L}\p{N}_&])#[\p{L}\p{N}_]+/gu) ?? []).filter((tag) => !/^#\d+$/.test(tag));
  const mentions = text.match(/(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu) ?? [];
  const asks = asksIn(text);
  return [
    !text.includes("\n") && "is a single line; write all of it: first line, body, call to action, hashtags",
    length > MAX_CAPTION && `has ${length} characters, the limit is ${MAX_CAPTION}`,
    firstLine > FIRST_LINE && `has a first line of ${firstLine} characters; only about ${FIRST_LINE} show before "more"`,
    hashtags.length > MAX_HASHTAGS && `has ${hashtags.length} hashtags, Instagram allows ${MAX_HASHTAGS}: ${hashtags.join(" ")}`,
    mentions.length > MAX_MENTIONS && `has ${mentions.length} @mentions, the limit is ${MAX_MENTIONS}`,
    asks.length > 1 && `asks for ${asks.length} things (${asks.join(", ")}): keep the one that matters most for this post`,
  ].filter(Boolean);
}
