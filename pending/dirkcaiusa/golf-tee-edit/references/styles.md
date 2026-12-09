# 实拍样式展示 / Real-footage style gallery

以下截图来自已完成并核对的同一洞样片，经素材所有者允许公开。只提供截图，不附原片或整段视频。网页截图转换为 SDR/sRGB 便于浏览；实际交付仍保留 10-bit HLG，未加风格滤镜。

| 原色无轨迹 / Clean | C 短尾 + 记分卡 / Trail + card | 本洞结果 / Result |
| --- | --- | --- |
| ![原色无轨迹实拍截图](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.2.0/assets/examples/clean-shot.jpg) | ![C 白色短尾与当前杆数记分卡](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.2.0/assets/examples/style-c-scorecard.jpg) | ![免推后显示五杆加一](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.2.0/assets/examples/conceded-bogey.jpg) |

**原色无轨迹**：去掉空挥和等待，保留正式准备、完整挥杆以及短杆/推杆结果。无滤镜、音乐或自动放大。

**C 版白色短尾**：白色主体、轻微暗边，约 0.45 秒历史尾迹渐隐。头部跟随可见球心；只在失去可靠球位且用户允许时短时估计。上方信息卡显示 Par、当前杆数和击球阶段；位置按素材检查，不遮住球员、球线或球洞。

**结果卡**：这份实拍记录有四次击球，用户确认最后一杆由队友给推，最终 Par 4、5 杆、+1（Bogey）。结果出现后显示“免推”，不制造第五次挥杆或入洞镜头。真实洞号未知，因此没有填入虚构洞号。该成绩只属于这份示例，不是技能的固定模板数据。

想复用这套效果，可这样提出要求：

> 把这些素材剪成完整一洞，保留原色原声和推杆完整滚动。使用 C 版白色短尾与这套简洁记分卡，先按拍摄时间和击球场景分组，再核对洞号、Par 和成绩。未知信息留空；结果确认后才更新本洞成绩。

渲染参数、坐标和成绩时机见 [自动分洞与记分卡](scorecards-and-grouping.md)。样式只是可用默认值，用户当次选择优先。

## English

These are authorized screenshots from one reviewed real-footage pilot, not generated golf scenes. Only stills are published. Web previews are converted to SDR/sRGB; the delivered video keeps its original 10-bit HLG pipeline without a stylistic filter. The clean and trail screenshots show the same frame.

- **Clean:** remove practice swings and waiting; retain setup, full finishes and short-game outcomes. No default filters, music or zoom.
- **Style C:** a white trail with a subtle dark edge and about 0.45 seconds of fading history. Follow visible ball centers. Estimate briefly only after tracking loss and only with permission. The optional card shows confirmed Par, current stroke and shot phase.
- **Result card:** this pilot has four filmed strokes and a user-confirmed final concession, totaling five on a Par 4 (+1/Bogey). The result appears after the outcome and explicitly says “免推” (conceded). No additional swing or hole-out is fabricated. An unknown course hole number is omitted. These scores are example-specific, never defaults for new footage.

Example request:

> Edit these clips into one complete hole with the original look and sound, full putting rolls, style C and this compact scorecard. Group reviewed shot events by capture time and golf transitions, then verify hole IDs, Par and scores. Leave unknown values blank and reveal the result only after it is confirmed.
