# difit

[English](difit.md)

首次使用时，在技能目录安装 difit。需要 Git、npm 和 Node.js 22.12 或更新版本。

```powershell
npm ci --ignore-scripts --prefix assets/difit
```

```powershell
python -B scripts/open_review.py "<Before 路径>" "<After 路径>" --viewer difit
```

difit 只监听本机 `127.0.0.1`，在默认浏览器中打开审阅页。可从文件树选择变更文件，也可复制逐行评语。关闭或 Reload 页面时，difit 会在浏览器连接断开后停止本次服务。

difit 使用启动时传入的补丁。提案改变后，从同一对快照生成新补丁并重新启动审阅。刷新旧页面会断开当前连接。

核对变更文件、改名前后的拼写及空白差异。脚本输出 `launched` 表示已启动 difit 进程。看到预期页面后再确认审阅已打开。

[官方演示](https://yoshiko-pg.github.io/difit/) · [补丁输入说明](https://github.com/yoshiko-pg/difit#stdin)
