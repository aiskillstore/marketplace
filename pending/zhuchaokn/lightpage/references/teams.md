# 团队和团队可见作品

已有轻页微信设备凭证可操作团队。需要登录时用 `account login --wechat`，让用户亲自确认。

- `team create "团队名"` 创建团队，当前账号成为创建者。网络结果不确定时复用 stderr 中的 `operation_id`，用同一名称和 `--operation-id` 重试。
- `team list` 的 `id` 使用 8 位团队码。用它查看已加入的团队与待处理邀请、本人申请；`team accept 团队码` 接受邀请。
- `team join 团队码` 发起申请。创建者或管理员用 `team requests 团队码` 读取待处理申请，核对 UID 后按授权用 `team approve 团队码 UID` 或 `team reject 团队码 UID`。
- `team invite 团队码 UID` 邀请指定账号，由受邀人接受；`team members 团队码` 查成员。创建者可用 `team set-role 团队码 UID admin` 设置管理员，用 `member` 撤销管理员角色。
- `team remove 团队码 UID` 移除成员，立即失去团队作品的访问资格。核对团队与账号，按用户授权执行。非创建者可用 `team leave 团队码` 主动退出。

发布新作品用 `publish create /作品目录 --visibility team --team 团队码`；加 `--password-file /私有目录/password.txt` 可要求成员额外输入密码。改已有作品用 `publish visibility 作品UUID team --team 团队码 --revision 当前revision`，需要密码时同传 `--access-method password`，新设密码还须传密码文件。转为仅自己可见用 `publish visibility 作品UUID private --revision 当前revision`。

只有当前团队成员通过身份校验后才能打开作品；正确密码也不能让团队外账号访问。更新原作品用 `work update`，保留已设访问策略。将受限作品转为所有人可访问前核对用户授权。
