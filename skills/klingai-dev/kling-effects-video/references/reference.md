# 可灵特效视频 — API reference

| 动作 | 方法与路径 |
| --- | --- |
| 提交特效 | `POST /v1/videos/effects` |
| 查询任务 | `GET /v1/videos/effects/{task_id}` |
| 绑定 | `POST /console/api/auth/skill/init-sessions`，`POST /console/api/auth/skill/exchange` |

未设置 `KLING_API_BASE` 时，业务请求固定 `https://api-beijing.klingai.com`。

单图：

```json
{ "effect_scene": "pet_press_conference", "input": { "image": "<URL 或纯 Base64>" } }
```

双图，顺序与 `--image` 一致：

```json
{ "effect_scene": "hug_pro", "input": { "images": ["<第一张>", "<第二张>"] } }
```

Base64 不带 `data:image/...;base64,` 前缀。不传 `callback_url`。

成功状态是 `succeed`。成片在 `task_result.videos[0].url`。实际资源包扣减看成功结果里的 `final_balance_deduction.quota`，`list_price` 是原价。

模板和积分在 `data/effects.json`。每条还有模板中心的封面 `cover` 和参考视频 `video`。价格与模板中心「消耗积分」一致，提交前展示该模板的资源包扣减和原价。候选页用 `--preview` 生成：下载封面时优先请求 `x-oss-process=image/resize,w_320/format,jpg`。拿到的 JPEG 直接内嵌。拿不到小图再下原图，并用本地 jpeg-js 压成 JPEG。封面内嵌为 JPEG，参考视频只保留链接，不把远程封面贴进聊天。`--list` 和 `--preview` 不鉴权。

鉴权和绑定流程见 [SKILL.md](../SKILL.md)。

官方文档：

- [视频特效](https://klingai.com/document-api/api/effects/video-effects)
- [模板中心](https://klingai.com/document-api/api/effects/templates)
- [特效模板定价说明](https://klingai.com/document-api/video-effect-price)
- [接口鉴权](https://klingai.com/document-api/api/get-started/authentication.md)
