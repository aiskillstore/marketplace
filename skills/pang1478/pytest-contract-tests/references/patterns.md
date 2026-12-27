# pytest 可复用模式库

## 1. 契约矩阵（先写这张表再写代码）

| 契约 | 输入 | 期望输出 / 副作用 | 异常 |
|---|---|---|---|
| 正常 | 合法订单号 | 返回状态 paid 的 Order | — |
| 边界 | 金额为 0 / 最大值 | 拒绝或按规则放行 | ValueError |
| 空值 | None / 空列表 | 不抛 TypeError | ValueError("...") |
| 依赖失败 | 支付网关超时 | 订单状态不变、事务回滚 | GatewayTimeout |

## 2. 参数化模板

```python
@pytest.mark.parametrize(
    ("amount", "expected"),
    [
        (0, "rejected"),
        (1, "accepted"),
        (99999999, "accepted"),
        (-1, "rejected"),
    ],
    ids=["zero", "min_valid", "large_valid", "negative"],
)
def test_charge_amount_boundary(amount, expected):
    assert charge(amount).status == expected
```

## 3. fixture 规范

```python
@pytest.fixture
def order_repo(tmp_path):
    """默认 function 作用域；每个测试获得干净实例。"""
    repo = OrderRepository(db_path=tmp_path / "orders.db")
    repo.init_schema()
    return repo
```

- 需要跨测试复用昂贵资源（如 Docker 容器）时才使用 `scope="session"`，且必须保证只读或显式重置。
- 工厂函数用 `def make_order(**overrides): ...` 返回对象，避免共享可变字典。

## 4. HTTP 接口契约测试

```python
def test_get_order_returns_404_for_other_user(client, other_user_token, order_of_user_a):
    resp = client.get(f"/api/orders/{order_of_user_a.id}", headers={"Authorization": f"Bearer {other_user_token}"})
    assert resp.status_code == 404
    assert "stack" not in resp.json()
```

断言三件事：状态码、响应结构/关键字段、副作用（数据库未变化或未发送外部通知）。

## 5. 时间与随机性

```python
@pytest.fixture
def frozen_clock(freezer):  # pytest-freezegun，或自行注入 clock 依赖
    return freezer.move_to("2026-01-01 00:00:00")
```

优先在被测代码中注入 `clock: Callable[[], datetime]`，测试里传入 lambda，避免依赖 monkeypatch 全局状态。

## 6. 反模式速查

| 反模式 | 问题 | 替代 |
|---|---|---|
| `assert result` | 空列表/0 误判通过 | `assert result == []` |
| `mock.patch("mymodule.MyService")` | 把被测逻辑一起替掉 | mock 外部 HTTP 客户端，保留真实 Service |
| `with pytest.raises(Exception)` | 任何异常都通过 | `pytest.raises(ValueError, match="amount")` |
| `test_a` 写入全局文件供 `test_b` 读 | 顺序依赖 | 用 `tmp_path` 与工厂 fixture |
| 为 100% 覆盖率测 DTO getter | 低价值维护成本 | 只测含判断与状态的逻辑 |
