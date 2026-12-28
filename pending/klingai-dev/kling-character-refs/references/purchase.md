# 关联草稿与恢复生成

有草稿先按[购买后自动生成](after-purchase.md)提供选择。以下只读检测与手动确认命令不能与已授权的自动生成流程并行。

试镜继续校验已选定妆照和版本。定妆页、角色表和试镜逐项确认。恢复命令自动传入本次确认的模型，普通预检仍走原来的 --dry-run 和 --confirmed-model。

## 有任务的首次绑定

在原用户项目目录执行，S 指向本包 scripts 的绝对路径。先准备真实提示词文件及所需素材，沿用本包原有选型和预检。事先说明账号授权和优先使用本地素材的原因。用户明确同意绑定后，使用下列方式关联一项待创作的草稿。示例文件名和编号要替换为本项目实际值。

```bash
python3 "$S/kling.py" trial --approved-look look.json --prompt-file trial.txt --duration 5 --state jobs/trial.json --estimated-credits "$TOTAL" --price-source "$SOURCE" --bind-first
```

TOTAL 是该项全部费用对应的正数积分，不能填写每秒单价。SOURCE 写明实际区域、模型、规格、日期和报价来源。普通任务预览及其对应的提交也使用这两个参数，以便明确余额不足后自动核价恢复。报价只用于本地确认，不传入模型。如果暂时没核实单价，可在首次绑定时同时省略两项，恢复后先核价。已有可用账号不重复绑定。首次绑定不附带 --dry-run、确认或重试参数。未绑定的普通预览须在绑定后重新确认。素材应使用稳定的项目文件，含签名的临时网址不保存，缺少可恢复记录时仅从原稿重新预览。

## 仅购买或未授权时的手动恢复

按 SKILL.md 在本轮立即发出提示并启动可中断的只读查询。WATCH_STATE 是当前绑定或被拒绝的任务回执中返回的 watch_state，不能猜测文件名。每约 20 秒查询一次，默认 600 秒，最长 1800 秒。宿主支持短轮询时可以每 20 秒指定 --wait 0，累计最多 10 分钟。用户停止时立即停查。会话关闭后无后台推送。下列命令按状态分别运行。

```bash
python3 "$S/kling.py" watch-balance --state "$WATCH_STATE" --wait 600
# 有草稿且用户希望先看预览，或用户主动核实额度后恢复
python3 "$S/kling.py" resume --state "$WATCH_STATE"
# 缺价、价格过期或已变更，提供重新核实的报价后再预览
python3 "$S/kling.py" resume --state "$WATCH_STATE" --estimated-credits "$TOTAL" --price-source "$SOURCE"
# 改稿或放弃时撤销本次确认
python3 "$S/kling.py" cancel-resume --state "$WATCH_STATE"
```

- 通过 [账号信息查询](https://klingai.com/document-api/api/assets/account-usage) 的 GET /account/costs 查询近 30 天资源包。只认本次首次绑定或余额不足之后新购且生效的适用包，核对区域、账号、媒体、模型和有效期。余量统计延迟 12 小时，仅供参考，不证明支付订单成功或现金、测试余额实时到账。
- pack_detected 表示单独绑定没有草稿，只提醒开始创作。needs_balance_check 展示原稿但不提供确认。needs_price 重新核价后再预览。unknown、no_new_pack 或 unavailable 说明尚未核实，保留原稿，可继续查询。不得再次催购。
- awaiting_confirmation 时展示完整内容与本次 quote，并明确当前任务及费用。已核实报价最多沿用一天，确认编号 15 分钟内仅可使用一次。新预览取代旧确认。仅当用户看完新预览并确认这项费用后，运行一次 `python3 "$S/kling.py" resume --state "$WATCH_STATE" --submit-approved "$NEW_REVIEW_ID"`。上面的 NEW_REVIEW_ID 只能取恢复预览返回的 review_id。与普通任务的确认编号不能混用。
- 仅在受理后按新任务的 state 或项目项和版本 collect。状态不明时核实原任务，不切模型、不重发。若新任务也明确因余额不足失败，使用其新回执。账号、授权、区域、原稿、素材或模型变化时停止恢复并重做预览，不能沿用旧授权。
- 本地 .bind.json 和 .funding.json 保存任务参数、素材路径、原报价与校验信息。保护原项目、素材和记录，不能在聊天输出密钥、审批编号、内部摘要或授权链接。单独绑定只有检测记录，无草稿和生成授权。此流程仅覆盖图片和视频，不代购、不处理自动续费。
