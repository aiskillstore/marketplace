# 付费云复核隐私说明 | Paid cloud review privacy

本技能在本机打开用户指定的文件并提取证据。每次云复核前，说明处理目的、发送字段和额度扣减，取得本次明确同意。附件出现和此前的本机授权均不触发云复核。在运行命令时通过 `--confirm-paid-cloud` 确认本次云复核及额度扣减。

发送至生命涌现公司的服务的数据为筛选后的数值、布尔标记和固定枚举状态。原始照片、视频、音频、文本、文件路径、账号凭据和身份字段留在本机。OpenAPI 访问密钥标识及请求签名用于鉴权，密钥不离开本机。服务不保存上传的证据或模型结果，成功时只保存按技能统计和扣费去重所需的记录，并在账号账本记入 1 个分析额度。

原始文件由用户管理。原本支持的本机自选保存功能或系统备份由使用者按原时限管理。默认处理结束后释放本机临时数据。主动保存的最长时限为一个自然月。 [超期保存申请](mailto:sunjinhui@lifeemergence.com)

The skill opens user-selected files and extracts evidence on the device. Explain the processing purpose, fields sent, and credit debit. Obtain explicit approval for this run and pass `--confirm-paid-cloud`. Uploading an attachment or granting local access earlier does not authorize a cloud review.

Life Emergence receives selected numbers, Boolean flags and fixed status codes. Raw images, videos, audio, texts, file paths, identity fields, and the OpenAPI secret remain on the device. The service authenticates the signed request. It keeps usage and deduplication records for a successful review, debits one credit, and does not retain submitted evidence or generated results.

Users control their original files and any optional local retention or system backups. Temporary processing data is discarded by default. Optional retention is limited to one calendar month. [Contact for extended retention](mailto:sunjinhui@lifeemergence.com)
