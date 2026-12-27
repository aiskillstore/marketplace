---
name: pytest-contract-tests
description: 按项目约定生成并审查 pytest 测试（fixture 作用域、参数化、契约边界、异常路径与 mock 边界），并提供测试质量静态体检。当需要编写 pytest 单元测试/接口契约测试、给现有测试补齐边界用例、审查测试是否无效或过度 mock，或提到 pytest、fixture、parametrize、测试覆盖率时使用。
license: MIT
compatibility: Python 3.8+；pytest 7+（生成代码目标环境）
metadata:
  author: skill-forge
  version: "1.0.0"
  language: zh-CN
---

# pytest 契约测试与质量审查

## 适用场景

- 为函数、类或 HTTP 接口编写可维护的 pytest 测试
- 给遗留测试补齐空值、边界、异常与幂等性用例
- 审查已有测试是否存在"假通过"（无断言、过度 mock、断言的是 mock 自身）

## 不适用场景

- 性能测试 / 负载测试（用 locust、k6）
- 浏览器端到端测试（用 Playwright）
- 为无行为逻辑的纯配置文件凑覆盖率

## 快速工作流

1. **读约定**：先查 `pyproject.toml` / `pytest.ini` / `conftest.py` 与现有 2-3 个测试文件，沿用项目的 fixture 命名、工厂函数、标记与目录结构，不要自造风格。
2. **列契约**：把被测对象写成"输入 → 输出 / 副作用 / 异常"三栏。契约不明确的先问用户，不要靠猜。
3. **设计用例矩阵**（按优先级）：
   - 正常路径（典型输入）
   - 边界值（空、零、最大值、刚好越界、Unicode、重复）
   - 错误路径（非法类型、外部依赖失败、超时、权限不足）
   - 状态与幂等（重复调用、并发/顺序依赖）
4. **生成测试**：遵循 `references/patterns.md` 的 fixture 与参数化规范。先写断言，再写准备代码；每个测试只验证一个行为。
5. **质量体检**：
   ```bash
   python3 scripts/test_lint.py <测试文件或目录> --format markdown
   ```
   逐条核实脚本给出的线索（例如无断言、裸 `except`、mock 了被测对象本身），修正后运行 `pytest -q`。
6. **汇报**：给出新增用例数、覆盖的契约条目、以及仍未覆盖的风险点。

## 高信号规则

- **断言行为，不断言实现**：优先断言返回值与可观察副作用，不要断言内部调用次数（除非是外部副作用如"不发送邮件"）。
- **mock 只用于不可控边界**：时间、网络、随机、第三方 API 可以 mock；被测函数自身的协作者优先用真实对象或内存实现。
- **fixture 作用域就低不就高**：默认 `function`；有状态或会修改共享数据的 fixture 绝不升到 `module`/`session`。
- **参数化带可读 id**：`ids=[...]`，失败时能一眼看出哪组输入出错。
- **异常断言要精确**：`pytest.raises(ValueError, match="...")`，不用裸 `Exception`。
- **测试之间零顺序依赖**：任何测试单独运行（`pytest -k <name>`）都应通过。

## 关键陷阱

- 只测 happy path 会让"契约"变成"示例"，至少覆盖 1 个边界 + 1 个异常路径。
- `assert result` 对空列表/0/False 无效，要用 `assert result == expected`。
- 不要在测试里用 `time.sleep`；用冻结时间或注入时钟。
- 不要为了覆盖率去测 getter/setter 或框架自身行为。
- 若脚本提示"无断言"，先确认是否通过 fixture 的隐式校验或 `pytest.raises` 完成断言，避免误报。

## 延伸阅读

- `references/patterns.md`：fixture、参数化、契约测试与 HTTP 接口测试的可复用模式
