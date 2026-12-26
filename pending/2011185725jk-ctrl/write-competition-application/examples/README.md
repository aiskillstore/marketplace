# 示例配置说明

`depth-demo.json` 提供可运行的立体分解图与对照表示例。数据为虚构教学素材。另有两种基础输入格式：

1. `sample-content-map.json` —— 配合 `scripts/fill_docx.py` 填充**官方 `.docx` 模板**。
2. `sample-build-spec.json` —— 配合 `scripts/build_docx.py` 在**无官方固定模板**时从零生成规范排版 `.docx`。

```bash
# 路径 A：填充官方模板
python ../scripts/fill_docx.py official-template.docx output.docx --mapping sample-content-map.json

# 路径 B：从零生成排版文档
python ../scripts/build_docx.py sample-build-spec.json output.docx
python ../scripts/build_docx.py depth-demo.json demo.docx
```
