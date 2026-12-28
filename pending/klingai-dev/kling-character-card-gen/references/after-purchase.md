# 购买后自动生成

在原项目目录运行。S 为本包 scripts 绝对路径，WATCH_STATE 只取本轮回执。以下是按状态执行的独立步骤，禁止串联执行。只在当前会话前台使用，宿主必须支持取消、私密保存本轮随机值和独立复核账号报价。任一条件缺失，走手动预览。不要在聊天展示凭据、内部编号或签名。

## 购买前

首次成功绑定或明确额度不足时主动推荐一次对应的试用套餐。有原单须确认已明确拒绝或失败且未扣费。先核实该账号、地区、实际模型和规格的单项总积分与适用依据。没有稳定本地素材、报价或可恢复草稿时只提供购买入口及手动预览。禁止通过付费试单探测。

```bash
SESSION=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
python3 "$S/after_purchase.py" offer --state "$WATCH_STATE" --session "$SESSION"
```

仅在 choose_purchase 时完整展示账号标识与区域、素材、提示词、模型、时长、分辨率、数量、总积分、依据和有效期。说明“购买资源包由你在官网完成。选择购买后自动生成，即同意新包生效后按本次预览扣费生成一次。授权有效 24 小时，前 10 分钟每 20 秒查询一次。离开对话后停止查询，下次在本机原项目继续该任务时可自动生成。提交前可取消。” 使用返回的三个选项，不预选。没有按钮时只接受用户在当前预览后明确说“购买后自动生成”或同等明确的一次性付费授权。单独说“继续”“买好了”或打开链接均不授权。

- 仅购买资源包走 cancel 撤销预览选择，再展示对应入口。只读 watch-balance 可提醒到账，之后用户另行确认才手动生成。
- 暂不生成、放弃或改稿立即 cancel，保留草稿，停止轮询。
- 仅当用户明确选择第一项且预览未超过 5 分钟，才使用本次 offer_id 执行 authorize。收到 armed 后再引导用户自行购买。不得常驻后台。

```bash
python3 "$S/after_purchase.py" authorize --state "$WATCH_STATE" --session "$SESSION" --approve-once "$OFFER_ID"
```

## 在新对话继续原任务

仅在用户要求继续或查询之前的生成任务时触发。在同一设备、系统用户、可灵账号、区域、原项目目录、相同包版本下运行。切换账号、换设备或缺失本地记录均走手动预览。普通咨询、只写提示词、新创作或单纯打开对话不触发扣费。用户要求停止或修改时，找到对应任务后先 cancel，禁止先 check。

```bash
python3 "$S/after_purchase.py" pending
```

pending 只读本地索引，不请求接口。无结果先核对原任务回执，禁止猜测或补发。存在多个候选时展示任务名、模型、预计积分和到期时间，让用户选定要继续的一项。仅对确定匹配且仍在原授权范围内的任务，用其 state 和 handle 执行 recover。不要再调用 offer 或自行续期。

```bash
SESSION=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
python3 "$S/after_purchase.py" recover --state "$WATCH_STATE" --session "$SESSION" --handle "$HANDLE"
```

recovered 返回新 grant，旧会话立即失效。到 check_after_ms 后运行 check。原授权开始后 10 分钟内可以继续原轮询，超过后本次只查一次，未到账返回 paused。之后仅在用户再次主动继续原任务时重新执行 pending 和 recover。恢复时重新核实资源包和报价，原 24 小时截止时间不顺延。只有复核一致才在内部重建同一任务的预览，手动预览仍按原时限失效。授权使用后不可恢复。本地配置目录仅存签名索引及防重复使用记录，原项目保留有签名的 .once.json。不要公开、跨设备同步或手动复制这些记录。

## 到账与提交

在 armed 或 recovered 后保留返回的 grant。每 20 秒单独运行一次 check，首次及后续均以 check_after_ms 为最早允许时间。此时不并行执行 watch-balance、resume 或其他提交。waiting 或 wait_interval 仅等到下次查询，原授权起算 10 分钟后停止定时查询。paused 或关闭对话暂停检测，保留有效授权。unavailable 时说明未核实到账，不催购。一次只关联一个任务。检测按账号、区域、资源包标识、购买时间、生效期、旗舰版、图片或视频、适用模型和余量匹配。资源包接口不确认具体支付订单，余量统计可能延迟 12 小时，不能承诺实时到账。

```bash
python3 "$S/after_purchase.py" check --state "$WATCH_STATE" --session "$SESSION" --grant "$GRANT"
```

仅在 verify_price 时由宿主重新查询可信的当前账号报价并按同一规格核算。TOTAL 为新核实的总积分，BASIS 为原格式的实际报价依据，CHECKED_MS 为复核完成时的 Unix 毫秒时间。不得把旧预览、余量、价格页默认套餐或本机时钟单独当作复核结果。若无可靠报价源、原单状态不明、任何变化或不能在 60 秒内完成复核，先撤销，重新预览并等明确确认。此功能核对预计积分，服务端最终计费以账单为准。

```bash
python3 "$S/after_purchase.py" finish --state "$WATCH_STATE" --session "$SESSION" --grant "$GRANT" --total "$TOTAL" --basis "$BASIS" --checked-ms "$CHECKED_MS"
```

finish 最多执行一次，提交后按 state 续查，不再次弹确认。仅授权本次一张图片或一段视频，不含续拍、转正、其他镜头或配音。未收到明确结果或 check_original 时先查原单和账单，不重发、不换模型。任何失败不得沿用本次授权。未提交时用下列命令取消，若本机记录已进入提交阶段，只查原单。用户取消或改稿立即撤销。会话结束则丢弃本轮临时编号，保留原授权至到期。提交中断只能查原单。不要删除任务回执、.once.json 或本地已使用记录来绕过检查。

```bash
python3 "$S/after_purchase.py" cancel --state "$WATCH_STATE"
```
