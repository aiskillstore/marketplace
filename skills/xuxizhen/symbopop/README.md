# SymboPop

An agent skill for finding Unicode symbols by appearance, name or code point. It returns copy-ready characters and keeps combining marks, emoji sequences and paired punctuation together.

[Open the symbol picker](https://symbopop.com/en/) · [中文符号大全](https://symbopop.com/) · [Read the skill](./SKILL.md)

## Install

With the [skills CLI](https://skills.sh/), run

```sh
npx skills add xuxizhen/symbopop-skill --skill symbopop
```

For a manual installation, put [SKILL.md](./SKILL.md) in a folder called `symbopop` inside your agent's skills directory.

## Try it

| Request | Copyable result |
| --- | --- |
| 符号 ？带圈 | ?⃝ |
| Circled numbers from 18 through 22 | ⑱⑲⑳㉑㉒ |
| かぎかっこと二重かぎかっこ | 「」 『』 |
| Empty, checked and crossed boxes | ☐ ☑ ☒ |
| A hug in kaomoji | (つ≧▽≦)つ |

The circled question mark combines U+003F and U+20DD. Its alignment depends on the font.

## Data and privacy

The skill consists of Markdown. Common sequences work offline. For uncommon forms it can consult the [static catalog](https://symbopop.com/catalog/index.json), which includes links to regional examples in 27 locales. Lookups use fixed file URLs, with no need to send the user's search text or use an API key.
