# 创作 Agent 配置与样图 · 业务参考

本页保留原组件的业务方法、示例或宿主操作。宿主工具按本机实际注册情况使用；可灵媒体请求统一使用本包入口和本次确认单。

## 参数说明与创建前校验

| 参数 | 必填 | 规则 |
| --- | --- | --- |
| id | 是 | `/^[a-z][a-z0-9-]{0,63}$/`，1–64 字符，小写字母开头；不能有下划线、空格或路径穿越 |
| name | 是 | 可读显示名，不与 id 混淆 |
| emoji | 是 | 选择一个相关 emoji；不是工具权限 |
| description | 是 | 非空，≤1024 字符；职责、具体场景和常见用户表达 |
| prompt | 是 | 完整任务和约束正文，不能只填标题 |
| tools | 否 | 已注册工具名数组；未列出的领域工具不会因绑定技能而自动授予 |
| skills | 否 | 已安装、允许使用的 Skill ID 数组；不填写中文显示名 |
| model | 否 | 推荐省略；不因“复杂”就自行选不存在的模型 ID |
| avatar | 否 | 有真实来源才填，不虚构头像文件 |

用户确认后，调用 `create_subagent` 工具，传入所有参数。该工具自动写入 `tools-policy: explicit`，无需把它作为额外参数传入。

## 职责到最小工具配置的例子

下表是选择起点，不是给所有 Agent 授予全部工具。先核对当前宿主工具清单与按需加载规则，用户确认的是实际配置；缺工具就说明无法执行该步骤，不填旧平台权限名。

| 专门职责 | 业务 Skill | 按需要配置的领域/文件工具 |
| --- | --- | --- |
| 仅写或润色口播 | writer | 无须媒体工具；要读写会话文本才加 read_file/write_file，要读附件文档才核对 read_document |
| 根据已确认文本配音 | audio-generation | list_audio_voices、generate_audio；不附带视频或音源分离权限 |
| 分析附件图片/视频 | content-understanding | content_understanding；仅需枚举输出目录时加 list_files，search_files 不能枚举媒体文件名 |
| 特定业务生图/改图 | image-generation | 按所需平台配置 generate_image 或 submit_kling_image；需要主体管理才逐项加实际管理工具 |
| 公开信息研究 | web-research | web_search；需要保存报告时加write_file，搜索答案不等于独立核验原文 |
| 特定业务生成视频 | video-generation | 统一使用 submit_kling_video，由宿主计算兼容模型；需要事前素材分析才另加 content_understanding，不把视频生成当时间线剪辑 |
| 剪接已给素材 | video-editing | shotcut_probe_media、shotcut_project、shotcut_edit_timeline、shotcut_render_video；确需滤镜/转场/合成才另加对应 shotcut_manage_filters / shotcut_manage_transitions / shotcut_manage_composite |

即使能力相关也不能无条件授予：创建一个配音助手不等于授予 create_subagent/delete_subagent；只写文案不授予所有媒体工具。prompt 对每项实际权限写明输入条件、何时调用、取消/失败何时停止和交付依据，沿用原有创建示例与确认步骤。
