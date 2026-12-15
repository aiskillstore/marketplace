# Character looks / 角色造型 (1.4.0)

Every cast member can look different, and the look can be written in words. Colours, hair,
clothes, hats and face details come from three sources, from least to most control:

| You write | What happens |
|---|---|
| `"theme3d": "auto"` (or `CAST: ava=auto:Ava`) | A generated, coherent outfit: top, bottoms, shoes, hair colour and style, skin, sometimes a hat or a face detail. It changes per episode (seeded by `lookSeed`, else the title) and stays the same on every re-render of that episode. Generated members are kept apart: no two wear near-identical tops or the same hair. |
| `"look": "red hoodie, blue jeans, black ponytail, glasses"` | On a preset (`builder`), only the parts you name change. On `auto`, the parts you name are kept and the rest is filled in to go with them. English and Chinese both work: `红色卫衣、牛仔裤、黑色马尾、戴眼镜`. |
| `"theme3d": "builder~2"` | The preset's own outfit in another colourway (2, 3, …), for a crowd or a twin. |

`customPalette`, `colors` and `palette` (`shirt`, `pants`, `hair`, …) still win over a look, part by part.

## In a screenplay / 剧本写法

```text
CAST: bob=builder:Bob:smirk:look=red hoodie+black ponytail, ava=auto:Ava:smile, sam=smiley~2:Sam:deadpan
LOOK sam: 黄色毛线帽、戴眼镜、格子衬衫
LOOKSEED: pilot-2
```

- `look=` on a CAST entry: words joined with `+` (`look=navy suit+side part+sunglasses`).
- `LOOK <id>: …` on its own line: any words, commas or 、 between them; added to that member's look.
- `LOOKSEED: …` re-rolls every generated look of the episode (keep it to keep the cast; change it to recast).
- `variant=2` on a CAST entry is the same as `builder~2`.

The shot list's header has a **Cast looks / 角色造型** line with what each dressed member wears,
in words, so you can check the cast before rendering. `describeEpisodeLooks(spec, "zh" | "en")`
and `resolveEpisodeLooks(spec)` in `render_preview.mjs` give the same for tools.

## Words / 词汇

- **Colours** (+ `light` / `dark` / `pastel` / `bright`, `浅` / `深` / `亮`; two colour words together blend): white, black, gray, charcoal, silver, red, crimson, burgundy, maroon, orange, coral, amber, yellow, mustard, gold, lime, green, forest, olive, mint, sage, teal, turquoise, cyan, sky blue, blue, royal, cobalt, navy, denim, indigo, purple, violet, lavender, lilac, pink, hot pink, rose, magenta, peach, salmon, brown, chocolate, tan, khaki, beige, cream, camel; hair also blonde, ginger, auburn. 白 黑 灰 炭灰 银 红 大红 酒红 枣红 橙 橘 珊瑚 黄 柠檬黄 姜黄 金 青柠 绿 墨绿 军绿 橄榄 薄荷 青 湖蓝 蓝 天蓝 宝蓝 藏青 海军蓝 牛仔 靛 紫 薰衣草 香芋 粉 桃粉 玫红 洋红 桃 棕 咖啡 褐 巧克力 卡其 米 奶白 奶油 驼.
- **Tops / 上衣**: hoodie 卫衣, tee 短袖/T恤, shirt / polo 衬衫, jacket 夹克/外套, sweater 毛衣, tank top 背心, dress 连衣裙, suit 西装, coat 大衣/风衣, jersey 球衣, tunic 长衫. Name an inner top with an outer one (`black jacket, red tee`, `白T恤外面穿黑色西装`) and it shows underneath.
- **Bottoms / 下装**: jeans 牛仔裤, pants 长裤, shorts 短裤, skirt 短裙, overalls 背带裤.
- **Patterns / 图案**: striped 条纹, plaid 格子, star 星星, heart 爱心, plain 纯色.
- **Hair / 发型**: bald 光头, buzz cut 寸头, short hair 短发, messy 乱发, spiky 刺猬头, curly 卷发, long hair 长发, bob 波波头, ponytail 马尾, pigtails 双马尾, bun 丸子头, side part 侧分. A colour next to hair words colours the hair (`black ponytail`, `金色长发`).
- **Hats / 帽子**: cap 鸭舌帽, beanie 毛线帽, crown 皇冠, hard hat 安全帽, top hat 礼帽, headphones 耳机, chef hat 厨师帽, bow 蝴蝶结 (a colour word in front colours it).
- **Face / 脸**: glasses 眼镜, sunglasses 墨镜, beard 胡子, mustache 小胡子, freckles 雀斑, blush 腮红.
- **Skin / 肤色**: pale, light, medium, tan, olive, brown, dark skin (白皙、浅肤色、小麦色、深肤色).
- **Build**: kid 小孩 / 小个子.

## LEGO rendering

- Hairpieces are moulded per style: buzz, short, spiky, curly, long (down the back and over the shoulders), bob, ponytail and pigtails (with a coloured tie), bun, side part, plus the classic messy and bob pieces. A hat hides the crown; long hair and tails still hang below it.
- Tops are torso prints: hoodie, collar and buttons, an open jacket over an inner top, a suit with a white shirt and tie, a tank top, a dress with a waist line and a skirt piece over the legs, a belted coat, stripes in the accent colour, plaid, a star or a heart. Overalls print the bib, straps and buttons.
- Shorts and skirts print bare skin on the lower legs; named shoes print on the feet. `kid` (小孩) uses the short legs. Hats: cap, beanie with a bobble, top hat, crown, headphones, a bow, and the hard hat and chef toque.
- Skin tones are LEGO's own: the classic yellow and the nougat range. The face print gains glasses, sunglasses, a beard, a mustache, freckles and blush. A look that names a hairstyle takes the preset's work hat off unless it names a hat.

## Limits

- Words outside this list are ignored, and the shot list's Cast looks line shows what was understood.
- Looks change what the cast wears, not who they are: the archetype still sets the acting defaults.
- A generated look is chosen from harmonious palettes, not from the story; name the parts that matter
  to the story (a chef's hat, a hero's red hoodie) and let the rest be generated.
