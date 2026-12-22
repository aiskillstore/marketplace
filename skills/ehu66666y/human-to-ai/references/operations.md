# 经营测算的输入与停手条件

这些工具让 AI 检验已列条件。只知道一句话时先按 [小店实操](field.md) 追一个问题。不要让老板先补全经营模型。下文示例文件都是虚构的，`example` 的 name 是去掉 .json 的文件名。工具调用方式见 [接入说明](agent.md)。

## 只有几个联系人，先画来源关系

`supply_map(nodes)` 直接接收 [来源样本](../assets/sources.json) 的 nodes。一个档口、司机、仓位、产地、熟人或唯一有权签字的人都是一个节点。给 id 和 label。upstream 放依赖的其他节点号，没问清留 null，已查到本次追溯边界才给空数组。evidence 写可找回的依据。substitute 是声称能替代它的节点号。

先看 gaps，再看 failure_impact 和 substitutes。shared_risk 表示有共同依赖，unknown 表示追溯不足，verify_capacity 仍需重新查实际容量。来源环路要拆开采购和退货，不自动断环。两种说法指向同一批实物时不能把数量相加。

## 有批次和排期后看能否做完

`supply_plan(doc, unavailable)` 读取 [花材店批次](../assets/chain.json)。unavailable 可省略，也可传多个依赖号同时中断。`supply_stress(doc)` 逐个模拟最多 32 个已列节点。直接试算时 via 要列全链路。联合复核会按来源表补上已知上游。使用当前核实的截止点 as_of，写带时区的 ISO 时间。历史样本只说明那个时点，工具不会用系统今天替换它。

| 输入 | 口径 |
| --- | --- |
| cash_cents、reserve_cents、committed_cents | 已确认可动用余额、必须留下的钱、当天已占用但未从余额扣除的支出，均为整数分。不能把在途、未认领或已计入余额的到账再加一遍 |
| lots | 每行 id、实物批次 batch、品项代号 item、原单位 unit、可订总量 qty、包装倍数 pack、起订量 minimum、每单位成本 unit_cents、该批首次启用费用 fee_cents、保守可用率 yield_bps、最迟到位时刻 arrival、报价有效截止 expiry、状态 state、出处 ref、依赖数组 via |
| shifts | 每行 id、实际作业组 crew、工作起止 start 和 end、扣除休息与杂事后的净分钟 minutes、依赖 via、排期凭据 ref。把装卸、运输、等候和客户到达时限计入窗口，同一组不允许重叠 |
| jobs | id、优先级 priority、成品数量 qty、成品单位 unit、所需材料 needs、所属 shift、准备分钟 setup、每份分钟 minutes_each、该单整批运费 freight_cents、截止 due、能否分批 split_ok、发运核查 dispatch、出处 ref。needs 每项含 item、unit、每份整数用量 each |

**不确定就扣掉。** 只有状态 confirmed、出处和路径齐、未过期、开工前能到且单位一致的批次参与。一个实物批次出现两次时两行都隔离。只能把已经换算并经人核实的单位写成同一种。可用率 9000 指按 90% 向下取整。报价有效期仅判断此刻能否讨论采购，不等于保质期、到货或合规保证。

**先保老单。** priority 为 unknown 时先停下来核实，firm 代表已承诺，request 仅询价。各组按到期和编号排序。dispatch 只有人工确认这批确实还需安排时才可写 clear。未答应分批用 false 或 null。先算当前轮能放下多少 feasible，再给符合拆分条件的试排量 planned。前面未解决的承诺会挡住后面任务。planned=0 不证明做不到任何数量，feasible=null 代表条件不足未试算。

**不重复用货。** 在同一个采购窗口内按批次整包、起订量、一次费用和损耗逐项择低成本方案，已买未用部分可以继续分配。分配顺序固定，后单不会回头挪走前单资源。不是跨多日全局最优解。每单只占用一个作业时段，不会自动调班、推算连续多车行程、替代料或第二批成本。超过计算边界时会要求缩短时间窗或选用经确认的大单位。拒绝后不能擅自丢掉关联订单。

## 钱什么时候可能不够

- `cash_review(snapshot,lines)` 配合 [包装店快照](../assets/shop.json) 与 [收款疑点](../assets/payments.json) 使用。每笔用稳定行号 id 和凭据定位 ref，另给 party、kind、cents、currency、status、order。仅 incoming、CNY、posted、付款方与订单明确且不重复才给待人查验的候选。没有自动认领。代付、退款、转账、分摊和不清楚的金额都回到原件核对。
- `cash_window(doc)` 读取 [现金日历](../assets/cash.json)。day 是当地起算日，days 为 1 到 120 天。opening_cents 是扣除冻结和待认领款后、尚未计入表内拟收拟付的可用余额，floor_cents 为预留额，late_days 为推迟天数。entries 必须明确给出，空数组只表示本次没列现金变化。每行给 id、ref、day、kind（in 或 out）、status、cents。已在期初计入的用 included 排除，收入仅纳入 due，支出把 due 和 possible 都纳入。未明支出会阻断测算。更早已逾期的支出先核实，不默认为已付。
- 同一天先付再收，分别计算按期 scheduled、推迟 late、无新进款 no_new_inflow。first_breach 是**第一次**低于预留额，gap_cents 是期间**最深**差额，可能不在同一天。outside 是不在本窗口内的项目。账期和期初金额必须经人复查，承诺回款不当作到账凭据。
- `daily_review` 将 [day](../assets/day.json) 的 snapshot、committed_ids、outlay_ids 和 [sources](../assets/sources.json) 的 nodes、[chain](../assets/chain.json) 整份作为 chain、[cash](../assets/cash.json) 整份作为 cash 一起送入。可附 unavailable。要求同一截止点及期初口径。job.id 等于对应事项号。已承诺单须同时有符合数量与单位的 case、一条最新有效且 pending_qty 一致的 dispatch_check和人工确认的 clear。系统不能判断原话语义，先请本人查实是否全数还需安排。部分发出、数量不符或时间不一致先停，分清已发未签、已签和真正待发。
- committed_ids 与 outlay_ids 分别引用当天已占用支出行和本次试排的预计支出行，不能重叠。改变方案后要重新核对现金行。若金额、日期或来源不一致，stops 中列明原因，这时不能拿单项的可行量答应客户。试算不覆盖未披露的旧债、退款、其他业务和临时开销。

**复核样例。** 老客的 70 份需 80 束原料、140 张包装纸，共 2,850 元含费用。两家共用早班车。330 分钟扣去 220 分钟和新单准备的 10 分钟，按每份 3 分钟只够再做 33 份。对方想再加 60 份但未同意分批，试排 0。尾款延迟时 18 日付租后只余 350 元，第一次低于 800 元预留线，19 日再考虑 350 元退换支出，最大缺口 800 元。不能用那笔归属不明的 2,000 元填平差额。

## 是真的能一个人干，还是只把别人的活转给老板

1. `transition(doc,view)` 依 [工作样例](../assets/work.json) 检查流程、缺席、替补、操作卡和试点。view 与 [业务命令](tools.md) 一致，absence 另传 absent。既没有记录又没有架构时先从一次交付复原，不强编部门。
2. `capacity(doc)` 用 [忙日方案](../assets/capacity.json) 比总工时与现金。历史格式的现金字段为**整元**。`delivery(doc)` 是 [简化单品演练](../assets/delivery.json)，只按主供优先和同一计价单位。与新增分制工具之间需显式换算，不能直接混用。
3. `coverage(doc,unavailable)` 和 `coverage_stress(doc)` 用 [现场排期](../assets/roster.json) 查固定时间冲突。people 每人一个代号 id，start、end、confirmed、ref 记录本人确认的可用时段。appointments 逐项给 id、label、mode（onsite、approval 或 review）、start、end、before、after、eligible 和 ref。before、after 是出发和返程或交接缓冲分钟，不能用未知代替 0。eligible 只列有资格的真人。按实际身份合并一人多岗，未答应到场的临时工不算。
4. 工具尝试把每件事完整交给一人，相邻窗口可首尾相接。结果为 review_only 仍要人确认。uncovered 表示有缺口，search_limit 表示没有算完，不得当作无人能干。需同时两个人搬运就拆成两个同时间的岗位。同一车辆、工具或场地要独立检查。总工时过关后仍需做这一层。
5. 一个人从零创业用 `founder_start`，再传 `founder(doc,view)`。view 可选 choose、interview、offer、economics、team、next、open。细节见 [从零开张](founder.md)。有样品和有客户承诺是两道不同的关。

## 本地和云端如何比较

`deployment(doc)` 用 [虚构报价](../assets/deployment.json)。policy 为 unknown、onsite、redacted、approved，依次为尚不明确、必须在批准环境、只可送脱敏资料、明确批准。reliability 为 steady、unstable 或 unknown。support 为 none、helper、maintainer 或 unknown。needs_offline 表示断网是否还得做。months 为比较月数，cases 为同口径的月均合格件数。

每个方案要有 name 和 route（hosted、api、desktop、server 或 hybrid）。setup_cents 是一次费用。platform_cents、usage_cents、upkeep_cents、review_cents 分别是每月平台、调用或电费、维护和复核成本。真实缺项写 null。approval、quality、peak_test 分别为用途授权、真实样本和高峰实测。按路线另要 local_test、offline_test、redaction_test 证明本地可用、离线可接手、脱敏与出站通过。没有实证就留空。只在通过限制的候选中比较总费用。未获准使用真实材料时只拿虚构数据测试接通，保留质量未验证。
