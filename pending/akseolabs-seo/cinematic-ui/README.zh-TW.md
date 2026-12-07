# Cinematic UI 2.0 — Director's Cut

**版本 v2.11.0** · 為品牌官網和 SaaS 後台設計、實作與試片的 Agent Skill。

先找出一條只適合這個產品的設計規則，再用一個有理由的反差，讓訪客注意到重點或做成一件事。
Cinematic UI 會把這個決定做成可操作的介面，再檢查實際畫面。官網可以借用電影的構圖和節奏，
後台則從日常任務出發，用精密儀器工藝（Precision Instrument Craft）安排畫面。

**[官網](https://cinematicskill.com/zh-tw/)** · **[線上 Demo](https://cinematicskill.com/zh-tw/gallery/)** · **[文件](https://cinematicskill.com/zh-tw/docs/)** · [English](README.md) · 繁體中文

```bash
git clone https://github.com/akseolabs-seo/cinematic-ui ~/.claude/skills/cinematic-ui
```

接著告訴你的代理：`/cinematic-ui 幫一個手沖咖啡訂閱品牌做首頁`

## 2.0 宣傳片

[![觀看 Cinematic UI 2.0 宣傳片](docs/launch-film.jpg)](https://github.com/akseolabs-seo/cinematic-ui/releases/download/v2.8.0/cinematic-ui-2.0-launch.mp4)

**[觀看宣傳片](https://github.com/akseolabs-seo/cinematic-ui/releases/download/v2.8.0/cinematic-ui-2.0-launch.mp4)** · 1 分 30 秒，MP4，有聲音

## 線上 Demo

**[cinematicskill.com](https://cinematicskill.com/zh-tw/gallery/)** 上有十個可以實際操作的網站，全部由代理使用這個 skill 做出來。品牌都是虛構的，成品是真的。點畫面就能開啟網站；每個 Demo 也附上企劃書，寫明它選了哪位導演、什麼媒材、什麼主角和調色，以及為什麼這樣選。官網的[中文作品集](https://cinematicskill.com/zh-tw/gallery/)收中文作品，[英文作品集](https://cinematicskill.com/gallery/)收英文作品。

<table>
<tr>
<td width="50%"><a href="https://cinematicskill.com/demos/latent-film-lab/"><img src="docs/demos/latent-film-lab.jpg" alt="潛影沖洗所"></a><br><b>潛影沖洗所</b>，底片沖洗<br>安東尼奧尼《春光乍現》<br>在暗房裡顯影的真實檔案照片 · <a href="https://cinematicskill.com/zh-tw/gallery/latent-film-lab/">企劃書</a></td>
<td width="50%"><a href="https://cinematicskill.com/demos/beichen-er/"><img src="docs/demos/beichen-er.jpg" alt="北辰動物急診醫院"></a><br><b>北辰動物急診醫院</b>，24 小時動物急診<br>大衛．芬奇《索命黃道帶》<br>一條連續手繪的線 · <a href="https://cinematicskill.com/zh-tw/gallery/beichen-er/">企劃書</a></td>
</tr>
<tr>
<td><a href="https://cinematicskill.com/demos/tieout/"><img src="docs/demos/tieout.jpg" alt="勾稽"></a><br><b>勾稽</b>，會計 SaaS<br>庵野秀明《正宗哥吉拉》<br>排版成型的會計文件 · <a href="https://cinematicskill.com/zh-tw/gallery/tieout/">企劃書</a></td>
<td><a href="https://cinematicskill.com/demos/retour/"><img src="docs/demos/retour.jpg" alt="回眸"></a><br><b>回眸</b>，香水新品發表<br>瑟琳．席安瑪《燃燒女子的畫像》<br>只靠一支燭火照明的即時 3D 玻璃瓶 · <a href="https://cinematicskill.com/zh-tw/gallery/retour/">企劃書</a></td>
</tr>
<tr>
<td><a href="https://cinematicskill.com/demos/lockwork/"><img src="docs/demos/lockwork.jpg" alt="Lockwork"></a><br><b>Lockwork</b>，AI 營運代理（英文）<br>Robert Wise《The Andromeda Strain》<br>即時排版的監控牆 · <a href="https://cinematicskill.com/gallery/lockwork/">企劃書</a></td>
<td><a href="https://cinematicskill.com/demos/purser/"><img src="docs/demos/purser.jpg" alt="Purser"></a><br><b>Purser</b>，企業費用卡（英文）<br>Billy Wilder《The Apartment》<br>單色 CSS 3D 辦公室 · <a href="https://cinematicskill.com/gallery/purser/">企劃書</a></td>
</tr>
<tr>
<td><a href="https://cinematicskill.com/demos/lull/"><img src="docs/demos/lull.jpg" alt="Lull"></a><br><b>Lull</b>，事故應變與待命（英文）<br>Edgar Wright《Baby Driver》<br>以產品介面當作整個世界 · <a href="https://cinematicskill.com/gallery/lull/">企劃書</a></td>
<td><a href="https://cinematicskill.com/demos/odd-lot/"><img src="docs/demos/odd-lot.jpg" alt="Odd Lot"></a><br><b>Odd Lot</b>，設計工作室作品集（英文）<br>Godard《Pierrot le Fou》<br>平塗原色與排版文字 · <a href="https://cinematicskill.com/gallery/odd-lot/">企劃書</a></td>
</tr>
<tr>
<td><a href="https://cinematicskill.com/demos/lattice-matrix/"><img src="docs/demos/lattice-matrix.jpg" alt="Lattice Matrix cut"></a><br><b>Lattice（Matrix cut）</b>，LLM 閘道（英文）<br>The Wachowskis《The Matrix》<br>由產品流量組成的字元串流 · <a href="https://cinematicskill.com/gallery/lattice-matrix/">企劃書</a></td>
<td><a href="https://cinematicskill.com/demos/lattice-kiki/"><img src="docs/demos/lattice-kiki.jpg" alt="Lattice Miyazaki cut"></a><br><b>Lattice（Miyazaki cut）</b>，同一個產品（英文）<br>宮崎駿《Kiki's Delivery Service》<br>水粉風格的繪製背景板 · <a href="https://cinematicskill.com/gallery/lattice-kiki/">企劃書</a></td>
</tr>
</table>

## v2.11.0 有什麼新變化

**五軸非模板 SaaS 工作介面引擎**讓後台有自己的設計流程。依照使用者手上的任務，選擇導覽與版型、
色彩與材質、第一眼該看到的資訊，以及一個能幫忙判讀的小圖像。最後做一次跨產業換名測試。
如果只改字，就能把資金管理介面變成維運監控台，版型和第一眼資訊都得重做。

資金管理可以先顯示可用餘額和明細，排程工具可以直接打開行事曆，CRM 則可以把 AI 摘要放在客戶紀錄裡。
監控範例仍可參考，鍵盤操作、焦點、搜尋及狀態切換都能沿用。
[五軸工作介面引擎](references/saas-archetypes.md) · [後台模式](references/app-mode.md)

## v2.10.0 奠定的基礎

- **六維創意引擎。** 決定畫面用什麼媒材、主體和文字怎麼疊出景深、光把視線帶去哪裡、
  縮成小圖後一秒能看懂什麼、第一次操作會揭露什麼，以及哪裡該停、哪裡該切。
  反模板鎖會檢查換上競品名稱後是否照樣成立，以及構圖和揭露順序是否複製了同一個參考。
  實作前和第一輪截圖後，都用四題檢查視覺錨點、節奏、AI 味與任務成果。[創意引擎](references/creative-engine.md)
- **Framer 光學工藝。** 用 L0–L3 表面層級、細緻高光和字圖共構來安排視線。
  動態用來交代操作結果，手機版重新構圖。[光學工藝](references/framer-craft.md)
- **精密 SaaS 後台模式。** 從操作人員的任務出發。範例包含異常優先的監控圖表與下鑽、
  篩選、側邊紀錄檢視、命令面板搜尋和手機任務畫面。只有明確指定電影風格才選角，
  同一產品的官網和後台分開設計。[後台模式](references/app-mode.md)
- **Blender 棚拍套件與 Codex 生圖。** 先確認工具，再在素材規格寫好裁切、底色和文字留白區。
  用 Codex 或宿主原生生圖先出一張測試，或用 Blender 的無縫棚、暗色輪廓光、雜誌日光、
  賽璐珞藍圖四種棚拍配置。Runware 是備用路線，支援 `--ref-image` 參考圖和 `--mask` 局部重繪。
  [素材手冊](references/art-department.md)
- **反 AI 2.0 與試片。** `tells-check` 分 `site`、`app` 模式，可跨視窗檢查，
  並用組合訊號辨識濫用 Bento、假指標等問題，不會把每張後台圓角卡片當成缺陷。
  `app-screening` 預設納入 1280×800，檢查後台狀態與 WCAG AA 文字對比。
  就緒逾時會失敗，嚴格模式也會在發現重大問題時失敗。[反 AI 指南](references/ai-tells.md)

## 選擇製作規模

| 檔位 | 產出 |
|---|---|
| **Quick** | 15 行內的設計 brief、一條主導規則、一個有理由的反差，以及桌機和手機關鍵截圖。 |
| **Standard** | 六維創意、光學表面、素材流程，以及相應檢查工具的桌機和手機試片。 |
| **Flagship** | 完整分鏡與狀態，按需要製作 Blender 或生圖序列，並驗證減少動態版本與盲測。 |

## 安裝

**任何 agent，一行搞定**（Claude Code、Codex、Cursor、Gemini CLI 等，透過 [skills.sh](https://skills.sh/akseolabs-seo/cinematic-ui)）

```bash
npx skills add akseolabs-seo/cinematic-ui
```

**Claude Code**

```bash
git clone https://github.com/akseolabs-seo/cinematic-ui ~/.claude/skills/cinematic-ui
```

**Codex CLI**

```bash
git clone https://github.com/akseolabs-seo/cinematic-ui ~/.codex/skills/cinematic-ui
```

**其他 agent**：讓它讀 `SKILL.md` 即可。全部是純 Markdown、純 JavaScript 和 Node 腳本，不需要建置。

試片與算片腳本需要在你的專案裡安裝：

```bash
npm i -D playwright-core     # 使用已安裝的 Chrome 或 Edge
```

輸出影片或打包影格時需要 ffmpeg。

## 使用

```text
/cinematic-ui 用 Quick 做一個手沖咖啡訂閱品牌的首頁概念
/cinematic-ui 用 Standard 做事件應變產品的官網
/cinematic-ui 用 Flagship 做新品發表頁，加一段 Blender 產品序列
/cinematic-ui 用 Standard 做物流團隊的訂單管理後台
```

開始前會確認 Blender、原生生圖、Runware 備用路線和 Playwright，再依選定檔位製作與試片。
如果只要看方向或做審查，就不會改檔。會花費額度的生圖和對外發布都需要授權。

可在 skill 根目錄用內附範例試跑。

```bash
node scripts/tells-check.mjs kit/site-dom.html --mode site --mobile
node scripts/tells-check.mjs kit/app-shell.html --mode app --mobile
node scripts/app-screening.mjs kit/app-shell.html --routes "#/,#/items,#/items/3" --theme light,dark --strict
```

想把做好的網站錄成影片：

```bash
node scripts/render-film.mjs ./site --tour 30 --out tour.mp4
```

## 內容物

| 入口 | 用途 |
|---|---|
| [`SKILL.md`](SKILL.md) | 任務分流、設計檢查與各檔位的驗收要求。 |
| [`references/`](references/) | 官網與 SaaS 設計引擎、Framer 光學工藝、素材製作、反 AI 2.0 和選讀的電影調研。 |
| [`kit/`](kit/README.md) | DOM 與 3D 官網起手頁、精密 SaaS 後台範例、緩動、影格播放與選用調色。 |
| [`scripts/blender-rigs/`](scripts/blender-rigs/) | `blender-shoot.py` 使用的四套棚拍配置，可拍產品靜態圖或序列。 |
| [`scripts/`](scripts/) | 備用生圖、影格打包、官網和後台試片、AI 味檢查、文案比對與 MP4 導覽。 |

上方作品集和宣傳片記錄的是 2.x 的製作方式。驗收 v2.11.0 成品時，以專案實際畫面和操作結果為準。

## 誠實的限制

- 沒有在 Safari、Firefox、實體手機或螢幕閱讀器上驗證。流暢度無法在 headless 環境判斷。
- 程序生成的 3D 在特寫「大家都認得的真實物件」時仍然吃力。Skill 會跟你要素材、把弱的素材留在遠景，但它變不出產品照。
- 高斯潑濺只有說明、沒有實作。
- 它拉高下限、拉開變化幅度，不保證得獎。

## 致謝

建構於 [GSAP](https://gsap.com)、[Three.js](https://threejs.org) 與 [Lenis](https://lenis.darkroom.engineering)。

## 授權

MIT
