# 可灵生成与续查

Python 3.9+，仅首次浏览器绑定需要 Node.js 18+。从工作目录调用安装包内 scripts/studio.py 的实际路径。这里以一个镜头 S01 为例。

```bash
python3 scripts/studio.py shot 项目/breakdown.json --shot S01
python3 scripts/studio.py auth
python3 scripts/studio.py bind
python3 scripts/studio.py shot 项目/breakdown.json --shot S01 --submit
python3 scripts/studio.py collect --state 项目/jobs/S01.json --wait 60 --output 项目/S01.mp4
```

第一条仅构造本地预览，无需密钥。提示词和时长来自这一镜的报告记录。文生视频走 /text-to-video/kling-4.0。设置了 first_frame 则用 /image-to-video/kling-4.0，首帧决定画幅。输出取决于实际模型响应。

已有共享凭证可直接复用。auth 只查状态；仅缺失或失效时 bind，按官方页面完成授权。支持宿主注入 KLING_API_KEY，不在聊天或项目文件里收集密钥。KLING_REGION 可取 cn 或 sg，应与已有账号配置一致。业务请求分别发向 api-beijing.klingai.com 和 api-singapore.klingai.com，首次绑定会向对应可灵授权端点发送设备信息与包版本。预览和报告均不需要绑定。实际扣量以可灵账号账单为准。

提交前会记录外部任务号。同一项目内同镜号重复提交会被拦住。submitted、processing、submission_unknown 或 not_yet_visible 均继续用原 state 查；如果缺少任务号且服务端无法回显外部编号，先核实控制台记录，再用 collect --state 原记录 --task-id 系统任务号。下载失败也用原记录取回。无成片时交付当前状态和任务号。成功下载后检查文件可播放、时长和画幅，再交付。

用户要重做时保留旧镜号与任务记录，为新版本分配新镜号，先确认新增的可计费任务。不要为恢复旧单而新建镜号。
