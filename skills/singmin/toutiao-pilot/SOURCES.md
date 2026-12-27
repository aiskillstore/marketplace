# Sources & notices

本项目将五个上游项目中的选定文件按原样存放在 vendor，保留各自许可。为避免嵌套技能误触发，OpenMAIC 的入口改名为 fact-check.md。其余项目只作设计参考。下表链接固定到本次检出的版本。外部项目与本项目独立，未承诺兼容或背书。

| 来源 | 许可观察 | 实际用途 | 收录文件 |
|---|---|---|---|
| [yuwen-cool/yuwen-publish-precheck](https://github.com/yuwen-cool/yuwen-publish-precheck/tree/b9efdc6bc1938b40ad1c556fba65c562fc182be0) | MIT | 预检引擎与词表 | [scan.py](vendor/yuwen-publish-precheck/scripts/scan.py) · [terms.json](vendor/yuwen-publish-precheck/scripts/terms.json) · [THIRD_PARTY_NOTICES.md](vendor/yuwen-publish-precheck/THIRD_PARTY_NOTICES.md) · [LICENSE](vendor/yuwen-publish-precheck/LICENSE) |
| [JuneYaooo/social-account-doctor](https://github.com/JuneYaooo/social-account-doctor/tree/fbe7c19efc396e87296df4595710ee1463fb2c15) | MIT | 账号诊断词典 | [scoring-vocab.md](vendor/social-account-doctor/references/scoring-vocab.md) · [LICENSE](vendor/social-account-doctor/LICENSE) |
| [atian-create/lingzao-skill](https://github.com/atian-create/lingzao-skill/tree/1727b3a1acf83aa6754d08f0e3552be8550c5cb9) | MIT-0 | 选词与复盘 | [publishing-keyword-design-check.md](vendor/lingzao-skill/playbooks/publishing-keyword-design-check.md) · [post-publish-data-review-workflow.md](vendor/lingzao-skill/playbooks/post-publish-data-review-workflow.md) · [LICENSE](vendor/lingzao-skill/LICENSE) |
| [liuxingqitd/content-risk-detector](https://github.com/liuxingqitd/content-risk-detector/tree/f4eab1e77f806c7901503c06a3fc721d0924e6e6) | MIT | 跨平台风险线索 | [common-rules.md](vendor/content-risk-detector/references/common-rules.md) · [LICENSE](vendor/content-risk-detector/LICENSE) |
| [cclank/news-aggregator-skill](https://github.com/cclank/news-aggregator-skill/tree/ab8735b017f3676efe65c34d3c50cb852c37e477) | 未见根许可 | 参考多源聚合，自写离线排序与浏览器采集流程 | 无 |
| [guzhezao/writer-skill](https://github.com/guzhezao/writer-skill/tree/6d9433c339553ac4803d80a8989138b2911fc3fb) | 未见根许可 | 参考分阶段写作，自写图文流程 | 无 |
| [THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC/tree/c8f2e91a32a1df865f9ccae118e756501a384313) | MIT | 事实核查方法 | [fact-check.md](vendor/OpenMAIC/fact-check.md) · [LICENSE](vendor/OpenMAIC/LICENSE) |
| [axdlee/toutiao-publish](https://github.com/axdlee/toutiao-publish/tree/62b22f02f0eead8858a3265813f7ac53f5c46e36) | MIT | 参考编辑器预览与封面流程，未引入 shell | 无 |
| [mf-yang/toutiao-ops](https://github.com/mf-yang/toutiao-ops/tree/de89bba5ec820d8709ca8feec0241423f3d2bede) | CLI 标注 MIT，未见根许可 | 参考作品与收益分开回读，未引入 CLI | 无 |
| [OceanBBBBbb/auto_write_toutiaohao](https://github.com/OceanBBBBbb/auto_write_toutiaohao/tree/bbfa74d40ebac93331ac62d2573c5f2c21b8231e) | 未见根许可 | 仅 README 概念参考 | 无 |
