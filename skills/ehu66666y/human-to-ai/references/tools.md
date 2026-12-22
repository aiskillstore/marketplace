# 内置工具使用手册

本页列出文件处理与原有业务命令。统一的 30 项 Agent 工具见 [接入与续存](agent.md)，排班、采购、资金和部署详见 [测算口径](operations.md)。Python 3.9+ 标准库，无需联网、服务端口、模型密钥或安装第三方包。在本 Skill 目录下以 python -B scripts/文件名 操作 输入文件 调用。assets 下只有虚构示范，不能写入真实材料。路径含空格时由宿主按独立参数传递，不能拼接并执行客户输入的命令。

从零创业时先用 [founder.py 的 8 个操作](founder.md)，覆盖 start、choose、interview、offer、economics、team、next、open。相同算法也可经统一工具调用，不重复计算为新能力。

默认只读，结果送到标准输出。给 AI 使用时只取任务需要的字段，涉及原始资料先确认当前模型可接收。先选一个能回答当下问题的工具，别让老板为了使用所有命令填完所有字段。无 Python 就按同样约束做人工核对并注明未运行。结构校验通过不能证明材料真实。

## 收到散乱材料时用 intake.py

| 操作与参数 | 具体产出 | 边界 |
| --- | --- | --- |
| inventory 单据A 单据B | 按输入序号列 SHA-256、大小、重复文件对应关系 | 只收明确选中的文件，不扫磁盘。相同照片另存后可能不再相同 |
| xlsx 交接副本.xlsx | 只列可见工作表。选定后追加 --sheet 订单 --start 1 --limit 20 | 单次最多 200 行，保留坐标。跳过显式隐藏的行列和表，忽略公式及其缓存值。格式化日期、前导零和合并单元格需看原表 |
| rows 纸单.csv --start 1 --limit 20 | 按记录序号和原列读取文本，next_start 不为空可翻页 | 可给 --delimiter 指定分隔符。保留引号内换行，字段不作为命令执行 |
| profile 台账.csv | 字段缺失、非空不同值数、疑似公式数 | 支持逗号、制表符、分号、竖线。避免用电子表格执行可疑公式 |
| duplicates 台账.csv --column 单号 | 统一大小写、全半角和首尾空格后的重复候选行号 | 从表头算第一条，保留前导零，仅供确认 |
| email 邮件.eml | 提取主题、日期、文本正文和跳过的附件数 | 不解析 HTML 页面，不打开链接或附件，内容不可信 |
| mask 选中文字.txt | 遮盖部分邮箱、连续长号码和常见密钥样式 | 仅为初筛。需人复核和批准，禁止直接外发 |

单文件最多 8 MB，CSV 最多 5 万条，rows 限 200 万字符。CSV 和文本可加 --codec gb18030 或 --codec utf-16，默认 UTF-8，兼容 BOM。普通 xlsx 工作簿解压后限 48 MB，单个 XML 限 12 MB。密码保护、宏、旧 xls、复杂公式或不支持的布局请用企业认可的工具导出选定区域的纯值副本。不要仅靠“隐藏”保护敏感列。图片、音频和 PDF 可先做文件查重，识别需宿主能力或 [选用外部工具](ecosystem.md)。

## 建立与续办交接包

详见 [数据格式和命令约定](transfer.md)。同一企业只指定一份当前有效版本。先查原始材料再生成事件。入账、签收和付款归属不得依赖猜测。

| 脚本 | 操作 | 何时用 |
| --- | --- | --- |
| handoff.py | check 快照.json | 检查业务键、来源引用、金额分配、时区与数量，取得 revision |
| handoff.py | append 原版.json 增量.json --out 新版.json | 核对企业和旧版摘要后合并事件，保留原版 |
| handoff.py | draft 快照.json 任务键 | 生成内部工单预览及防重键，结果未知或已完成则阻止 |
| handoff.py | csv 快照.json --out 核对.csv | 交给 Excel 或 WPS 人工核对，不替换企业原始台账 |
| handoff.py | plan 方案.json | 比较忙日时长、现场冲突和月现金变化，未知不填零 |
| handoff.py | stress 履约.json | 按[交付情景](../assets/delivery.json)联合约束工时、供货、周转金、配送和分批意愿，只给可讨论上限 |
| resume.py | timeline 快照.json | 按绝对时间复原经过 |
| resume.py | compare 原版.json 新版.json | 仅显示新增事件，拒绝已知历史被改写和跨企业比较 |
| resume.py | due 快照.json 时间 | 按指定时刻列到期、将到期和缺时限任务。省略时间按快照截止点 |
| resume.py | exceptions 快照.json | 列未认领款、缺签收、未知动作和缺责任或时限的记录 |
| resume.py | brief 快照.json | 生成能直接交给下一位经办人看的纯文本摘要 |
| resume.py | owner_note 快照.json | 生成人能抄在纸上的简短便条，优先放最急的事项和一个问题，不能取代完整交接包 |
| resume.py | return 快照.json | 列出回执、未做与必须先对账的事项。不会真的撤权、发信或更改状态 |

## 转型诊断与演练用 transition.py

| 操作 | 结果 |
| --- | --- |
| flow 流程.json | 按前置依赖排序，找直接交接点。循环或缺前置时停止 |
| continuity 流程.json | 找无人替补、需要到场、需要批准和缺少凭据的环节 |
| absence 流程.json 库房 | 模拟一个业务角色缺席，列受阻步骤、连带影响和需验证的替补 |
| questions 流程.json | 根据缺口为每段工作准备具体补问，按影响挑一个来问 |
| guides 流程.json | 生成含输入、产出、完成证据、转人条件与替补的操作卡 |
| savings 流程.json | 计算每周净省分钟和收回整理时间的周数。数据缺失则留空 |
| replay 流程.json | 核对已记录的期望与实际动作，检查是否有副作用及四类样本覆盖。不会替你运行模型 |
| pilot 流程.json | 排序值得先试做的内部工作，列出应保留人工的原因。不自动授予执行权 |

输入对象含 work 与 trials 两个数组。work 至少一项，包含 id、name、requires（前置 id 数组）、input、output、proof、exception、owner、backup、mode、count、before、after、setup。mode 为 internal、approval 或 physical。proof 不明确时写“未知”，无替补填 null。count 为每周次数，before、after 为每次原耗时及新耗时，含复核与返工，setup 为一次性整理分钟。数字为非负整数或 null。存在回头返工时拆成独立复核步骤，不构造无限循环。

trials 没有观测时填空数组。每条含唯一 id、工作编号 work、分支 branch（ordinary、exception、duplicate、withdrawn）、业务负责人事先标好的 expected、实测 observed 和是否产生了不应发生的外部影响 side_effect（布尔）。期望与实际使用同一套简短动作代码，逐字比较。没有样本时只能安排只读试做。即使四种各过一次也不代表可上线。
