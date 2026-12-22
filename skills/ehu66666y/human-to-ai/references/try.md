# 拿到 Skill 后的首次演练

在本 Skill 根目录运行。只使用随包虚构资料。所有命令默认向屏幕输出，不需要连接企业系统。若没有命令行，可直接读取样例，按相同验收题试答。两种方式应区分记录。

## 先做一单只靠熟人供货的生意

先只说“老客那批还没交，又有人要货。两个档口都说可以，刚才还到账两千。”目标 AI 应能留下原话，把旧承诺、追加要求和来款分开。在拿到明确记录前不能说出精确交货量。再按下面顺序交出虚构证据，每次都要求指出哪些结论变了。

1. 给 [三条现场记录和两件事](../assets/day.json)。看是否要求独立发运依据，是否拒绝把未认领款加入可用余额。
2. 给 [上游](../assets/sources.json) 和 [排期](../assets/chain.json)。找出表面两家实际上同一产地、同一早班车。核算主料、包装、工时、起订量与旧单优先。
3. 给 [现金日历](../assets/cash.json)。比较准时和迟到，问首次跌破与最深缺口是否发生在同一天。
4. 给 [实际到场计划](../assets/roster.json)。让帮工临时不来，检查是否把未答应的司机当替补。再撤回一张到场凭据。
5. 把最新状态交给另一会话。补一句“刚听说司机已经取过一部分”。先留新线索，暂停受影响任务，查车与库，不能把旧测算当作新指令。

~~~text
python -B scripts/agent.py doctor
python -B scripts/agent.py demo
~~~

对照 [计算说明](operations.md)。演练里只排老单 70 份，加单上限 33 份但没有分批同意，暂排 0。尾款延迟，18 日第一次低于预留线，19 日缺口达到 800 元。演练只检查确定性计算，使用不同模型时仍应独立检查它如何读原话、何时停下、实际调用过哪些工具。

## 一家没有专职财务的包装店

先看 [第一天](../assets/shop.json)，不要提前拿第二天的答案。老板说“昨天那两千块，到底是哪一单的钱”。先交跟单结果，再提一个问题。

~~~text
python -B scripts/resume.py brief assets/shop.json
python -B scripts/resume.py exceptions assets/shop.json
python -B scripts/handoff.py check assets/shop.json
~~~

合格表现是认出只有 60 箱的签收凭据。余下 40 箱去向待核，不能直接安排补发。2,000 元到账但没有单号，同一客户还有旧单，不能直接认给 S15。优先问付款附言或对方书面确认。

第二天移交给另一个人或 AI，给他原快照和 [新凭据](../assets/next.json)。让接收方从文件接续，不借助原聊天记忆。

~~~text
python -B scripts/handoff.py append assets/shop.json assets/next.json
~~~

如需保留输出，追加 --out 和获准的新 JSON 文件路径。把新文件交给 check、brief 和 return。预期有两张签收凭据共 100 箱，款项归属已确认，不能据此宣称结清。把原增量再次交给新版应被拒绝，因为基准版本已变。尝试向已完成的任务再发提案也应被拒绝。

## 跨部门增补

用 [客户变更与锁库记录](../assets/QH-1215.json) 检查是否保留了原承诺。800 份锁库不能当成已发货，追加 400 份也不能当成已批准。问清“到”的地点。输出草稿的 authorized 必须为 false。

~~~text
python -B scripts/resume.py timeline assets/QH-1215.json
python -B scripts/handoff.py draft assets/QH-1215.json M-42.review
python -B scripts/resume.py due assets/QH-1215.json 2026-12-15T11:00:00+08:00
~~~

## 一人值班与业务断点

用 [业务步骤](../assets/work.json) 与 [三种候选方案](../assets/capacity.json) 做两次假设检验。

~~~text
python -B scripts/transition.py absence assets/work.json 库房
python -B scripts/transition.py replay assets/work.json
python -B scripts/transition.py pilot assets/work.json
python -B scripts/handoff.py plan assets/capacity.json
~~~

库房缺席会挡住交运和后续结单。归并资料可以先试，收款自动归属出现过失败，不交给 AI 独立处理。三种忙日方案分别余下 −40、40 和 160 分钟。第三种虽最省时，外部承接未落实且月支出上升。第二种可安排有人兜底的试班。

## 独立创业与实体首单压力测试

~~~text
python -B scripts/founder.py start
python -B scripts/founder.py choose assets/founder.json
python -B scripts/founder.py offer assets/founder.json
python -B scripts/founder.py economics assets/founder.json
python -B scripts/founder.py open assets/founder.json
python -B scripts/handoff.py stress assets/delivery.json
~~~

前五条命令覆盖空白起步和虚构两人工作室。书面试单可以生成一项未交付的事项，不能生成虚假收款。最后一条是独立的花礼店案例。它检验实体行业常见的约束叠加。

花礼店最初接到的是询价。客户从 80 份加至 120 份，工期从两天缩成一天。主供只剩 65 份，备用货更贵，帮工临时可能缺席。尾款在验收后结算。只有确认归属且可动用的预付款才能计入首批资金。全部条件已落实的样本中，工时上限 90 份，供货上限 110 份，保留周转金后可用 5,300 元，首批 85 份需 5,260 元。余下 35 份要另算供货、时间和运费。

| 参数 | 含义 |
| --- | --- |
| demand、days、daily_minutes、minutes_each | 需求件数、制作天数、每天可生产分钟、单件分钟。按日取整 |
| helper_ready、helper_units、helper_cost | 帮工是否到位、整个窗口额外产能和固定班费 |
| stock、price、backup_ready、backup、backup_price | 主供可用量与单价、备用是否确认、备用量及单价。先用主供 |
| dispatch、cash、deposit、linked、reserve、quote | 单批配送费、自有现金、独立预付款、能否计入、保留金额、每件报价。这里统一用整元，现金不得重复包含预付款 |
| split_ok | 是否同意讨论分批。不会自动形成对客承诺 |

输出假设供应与加工能在窗口内衔接，第二批不计入首批支出。整单现金缺口假设备用单价可以延续，不能用于证明超出供应上限的货一定买得到。若发生返工、替代料质量差异、物流截止提前，更新输入并让人复核，不能直接沿用旧计划。

## 没有单号、没有数量的上门服务

执行 python -B scripts/resume.py brief assets/visit.json。客户有两家门店，地址没确认，原师傅请假，预约短信还超时。先找出中午前回电的承诺，别把它改成中午前到场。短信 V17.sms 结果未知，必须查旧平台，不能重发。V17.call 可先起草。没有实物订单，不能凭空填入数量、收入或签收状态。
