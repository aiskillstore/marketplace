# Chinese (Simplified) patterns

Wikipedia's Signs of AI writing page describes English. Chinese AI text has its own habits, which Chinese readers call "AI味". This file is nudarofficial's editorial list for Simplified Chinese, built from these sources (all checked December 2026):

- Guo et al., "How Close is ChatGPT to Human Experts?" (2023), the HC3 corpus with 12,853 Chinese questions: ChatGPT answers are longer, tidily organized, neutral, define the concept first and avoid emotion.
- 简圣宇 (Yangzhou University), 《智能写作的"AI味"问题》, 中国社会科学报, 3 July 2026: bland "safe" vocabulary, sentences of even length, three- or four-part templates, fixed connectors (首先、其次、总之, 值得注意的是), empty closing formulas (由此可见, 具有重要意义).
- RUC 新闻坊, 《"AI味"到底是什么味儿?》 (Huxiu, 24 September 2025): 142 Xiaohongshu posts coded, plus AI essays compared with student essays. AI essays used 对偶 (paired antithesis) about 4 times per essay against 0.67 for students, and more 排比, 比喻 and 引用. They used fewer dashes than students (0.58% against 0.85%).
- 字母榜 on TMTPost, 《DeepSeek式的AI味》 (30 June 2025): DeepSeek's pseudo-scientific metaphors (量子纠缠, 熵增, 拓扑, 赛博) and ChatGPT's polite hedges (探索, 可能性, 值得注意的是).

Copyright © 2026 nudarofficial, CC BY-SA 4.0 (see LICENSE).

The checker runs these rules on lines that are mostly Han characters, after converting full-width ASCII to half-width and removing spaces. One phrase proves nothing: official documents, news and school essays use many of them. Several together, in a text that says little, is the signal.

## Inflated significance

Replace with what the thing actually did, using only what the text says, with the date, number or name the author gave. In a rewrite the author's claim stays: 具有里程碑意义 and 彰显了…底蕴 are the claim itself, so keep it at full strength, and keep the author's verb 彰显, not a synonym; change only the stock framing around it; don't flatten it into a description such as 底蕴深厚.

- 起着/发挥着至关重要的作用, 举足轻重的作用, 扮演着重要的角色 ("plays a role" is translationese)
- 具有里程碑意义, 有力见证, 不可磨灭的印记, 浓墨重彩的一笔, 彰显了, 深刻诠释了
- 开启/谱写了……新篇章, 为……注入了新的活力/动能
- Review level, because official and news writing uses them plainly: 发挥重要作用, 具有重要意义, 不可或缺

## Vague sources

- 有专家指出, 业内人士认为, 有研究表明, 不少专家认为

In new text, name the expert or the study, or drop the claim. In a rewrite the author's claim stays: keep it and flag the missing source in one line (SKILL.md decides). "研究表明" followed by a real citation is fine.

## Filler and false logic

- 值得注意的是, 需要指出的是, 值得一提的是, 毋庸置疑, 不言而喻
- 首先……其次……最后, 一方面……另一方面 (review): the "三段式" template readers spot first. Use it when there really are ordered steps.
- Template openers (review): 在当今……的时代, 随着……的不断发展, 在信息爆炸的时代
- Wrap-ups (review): 总而言之, 综上所述, 总的来说, 由此可见, 不难看出. Normal at the end of a long report; in a post or email, end on the last real sentence.

## Contrast and parallel frames

- 不是……而是…… (review): ordinary Chinese, but DeepSeek and other models use it to correct a misunderstanding nobody had. One is fine; one per paragraph is the tell.
- 不仅仅是……更是……, 这不是……这是……, 与其说……不如说……
- Stacked 对偶 and 排比: two or three balanced clauses in a row, four-character phrases lined up in pairs. Keep one if it earns its place; say the rest plainly.

## Buzzwords and borrowed metaphors (review)

- 赋能, 助力, 抓手, 闭环, 底层逻辑, 颗粒度, 深度融合, 全方位, 多维度, 深度剖析, 深入探讨, 重塑, 颠覆, 解锁
- Pseudo-scientific metaphors in non-technical text: 量子纠缠, 熵增, 拓扑, 克莱因瓶, 赛博, 时间的褶皱. Fine in a physics or maths text.
- Lush, abstract imagery (把信任比作……, "像萤火虫群般的未来") in a piece that needs facts.

## Chatbot leftovers

- 希望以上内容对您有所帮助, 如果你还有其他问题, 欢迎随时提问, 作为一个人工智能, 这是一个很好的问题, 当然可以!
- Review level, because people write them too: 以下是, 让我们一起, 你的观察很敏锐, 我能理解你的感受
- Source hedges: 公开资料有限, 根据现有资料, 相关信息并未公开, 不应被视为……

## Punctuation and typography

Chinese punctuation follows its own rules, so the English rules don't carry over:

- The Chinese dash is —— (two em dashes, 破折号). It is correct, and the RUC test found AI essays use it less than students do, so it is not an AI sign. A single — in Chinese text is a typo.
- Chinese quotes are “” (and 「」 in some styles). Don't turn them into straight quotes.
- Use full-width ，。？！：； after Chinese text. Half-width , . ? ! mixed into Chinese is a sign of careless editing or machine conversion, not of AI as such.
- Spaces between Chinese and Latin letters or numbers are a style choice. Some readers see them as AI, but many human style guides recommend them. Keep whatever the author uses.
- Chinese has no title case; a heading in English Title Case inside a Chinese text is still a formatting slip.

## Rewriting Chinese

- Keep the author's register: 公文 stays formal, a 小红书 post stays casual. Removing 套话 doesn't mean adding slang.
- Prefer a concrete verb to a vague one: "提高了一倍" beats "实现了显著提升", "上线了三个功能" beats "全面赋能业务".
- Break the even rhythm: mix a four-character phrase with a long sentence and a short one. Don't line up three balanced clauses.
- Keep numbers, names, units and dates exactly as written, including the author's choice of 阿拉伯数字 or 汉字数字.
- Write Simplified Chinese unless the user wrote Traditional; don't convert between them.
