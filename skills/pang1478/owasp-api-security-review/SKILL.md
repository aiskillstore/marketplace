---
name: owasp-api-security-review
description: 按 OWASP API Security Top 10 (2023) 对 REST/GraphQL API 代码做分级安全审查，输出带文件路径、行号、风险等级与修复代码的审计报告。当需要审查 API 接口安全、做上线前安全门禁、检查鉴权/越权/注入/限流/CORS 配置，或提到 OWASP、API 安全、BOLA、broken access control 时使用。
license: MIT
compatibility: Python 3.8+ (仅运行附带扫描脚本时)；纯文本指令可用于任意 Agent
metadata:
  author: skill-forge
  version: "1.0.0"
  language: zh-CN
---

# API 安全审查（OWASP API Top 10）

## 适用场景

- 上线前 / PR 合并前对 API 层做安全审查
- 针对某个具体框架（FastAPI、Express、Spring Boot、Django REST）的鉴权与输入校验复查
- 将安全审查结果转成可跟踪的修复清单与阻断门禁

## 不适用场景

- 渗透测试、漏洞利用、绕过鉴权（本技能只做防御性代码审查）
- 通用代码风格评审（请用代码审查类技能）
- 二进制逆向或恶意代码分析

## 快速工作流

1. **确定边界**：先确认要审查的入口文件（路由/控制器/中间件）和信任边界（外部请求 → 网关 → 服务 → 数据库）。只审查用户指定的目录，不擅自扩大范围。
2. **跑静态线索扫描**（只读、零依赖、不联网）：
   ```bash
   python3 scripts/scan_api.py <目标目录> --format markdown
   ```
   脚本只产出"可疑线索"，不是结论。**每一条都必须打开上下文核实**后才可写入报告。
3. **按 OWASP API Top 10 逐项人工判断**：清单见 `references/checklist.md`。重点优先级：
   - API1 BOLA / API5 BFLA：对象 ID 是否绑定当前主体，是否存在水平/垂直越权
   - API2 认证失效：令牌校验、过期、刷新、注销、密钥管理
   - API3 属性级授权：批量赋值 / 请求体字段白名单
   - API4 无限制资源消耗：分页上限、限流、批量接口、查询深度
   - API8 安全配置错误：CORS、TLS、默认凭据、错误详情外泄
4. **分级并给修复方案**：按 `references/report-template.md` 输出。每个问题必须包含：位置、触发条件、实际影响、可直接套用的修复代码、验证方法。
5. **给门禁结论**：明确写出 `PASS` / `PASS WITH NOTES` / `BLOCK`，并列出阻断项（Critical / High 未修复即阻断）。

## 高信号规则

- **先查授权，再查校验**：一个校验完美但越权可读他人数据的接口，风险高于缺少格式校验。
- **不要相信客户端传来的 tenant_id / user_id / role**：必须从会话或已验签令牌推导。
- **对 `id` 参数的每一次使用都问一句**："把 123 改成 124，会发生什么？"
- **路径级鉴权 + 对象级归属校验缺一不可**：只做前者是 BOLA 的头号成因。
- **错误信息分离**：内部堆栈只写日志，响应只返回通用错误码与 request_id。
- **修复建议必须适配目标框架版本**，不要给伪代码或跨语言无关建议。

## 关键陷阱

- 正则扫描会大量误报（例如测试文件、注释、字符串字面量），**不核实就报等于制造噪音**。
- 不要输出完整可用的攻击 payload 或绕过步骤；用"触发条件 + 影响"描述即可。
- 不要把"使用了 HTTPS"当作认证或授权已完成的证据。
- 报告里不要粘贴真实密钥、令牌或生产数据，统一脱敏。

## 延伸阅读

- `references/checklist.md`：OWASP API Security Top 10 2023 逐项审查要点与框架对照
- `references/report-template.md`：标准审计报告模板与严重度判定标准
