# 离线报告的第三方许可来源

离线报告使用下列第三方资源。许可和声明随技能目录发布。分享 HTML 报告时，请另附适用的许可声明。

| 资源 | 版本依据 | 许可和声明 |
| --- | --- | --- |
| TextMate 语法数据 | [`tm-grammars@1.32.22`](https://registry.npmjs.org/tm-grammars/1.32.22) | [包许可证](LICENSE-textmate.txt)、[各语法声明](NOTICE-tm-grammars-1.32.22.txt) |
| TextMate 主题数据 | [`tm-themes@1.12.12`](https://registry.npmjs.org/tm-themes/1.12.12) | [包许可证](LICENSE-textmate.txt)、[各主题声明](NOTICE-tm-themes-1.12.12.txt) |
| GLSL 语法 | [shader-validator 的 GLSL 语法](https://github.com/antaalt/shader-validator/blob/41c85da5c3a0fbdcbe87d3347583dabe59608b52/syntaxes/glsl.tmLanguage.json) | [MIT 许可](LICENSE-glsl-shader-validator.txt)，语法 JSON 按该提交原样收录 |
| Aurora 调色板 | [Raj Joshi 的 Zed Aurora](https://github.com/iamrajjoshi/aurora/blob/83477d4b4abc4aeca9465d9b1b56409e2cd6da97/themes/aurora.json) | [MIT 许可](LICENSE-aurora.txt)，已移植为 TextMate 格式 |
| Oniguruma WebAssembly | [`vscode-oniguruma@1.7.0`](https://registry.npmjs.org/vscode-oniguruma/1.7.0) | [绑定许可证](LICENSE-vscode-oniguruma-1.7.0.txt)、[Oniguruma 声明](NOTICE-vscode-oniguruma-1.7.0.txt) |

版本来自 [Shiki v4.6.0 锁文件](https://github.com/shikijs/shiki/blob/v4.6.0/pnpm-lock.yaml)。技能保留以上版本的 npm 发布包中的许可原文。语法和主题 NOTICE 摘录随报告分发的内容。语法声明省去按纯文本显示的 Ada、Gnuplot、Nginx、Org、Racket 的 GPL-3.0 条目，主题声明省去已由 Aurora 替换的 aurora-x.json 段。APL、DAX、Dream Maker 和 Tcl 的固定版本尚未确认再分发授权，因此报告以纯文本显示这些文件。更新 Shiki 时，按新锁文件复核来源版本并更新对应文本。

上游语法 NOTICE 之外，已核实的固定版本来源及许可文本见[语法补充声明](NOTICE-tm-grammars-supplement.txt)。离线报告统一使用上表的 GLSL 语法，包括 C++ 等语法内嵌的 GLSL。

### MPL 语法源码

下表链接到 MPL-2.0 许可、固定提交的原始文件，以及 tm-grammars 1.32.22 提供的语法源码。Shiki 的 Terraform 模块在该 JSON 上添加语言别名。分享内嵌这些语法的报告时，请告知收件人如何获取对应版本的源码。

| 语法 | 来源 | 源码 | 许可 |
| --- | --- | --- | --- |
| HCL | [固定提交](https://github.com/hashicorp/syntax/blob/2ec7cd10c9d6134e836bf85eb0f5aa010512bff4/syntaxes/hcl.tmGrammar.json) | [上游原始 JSON](mpl-grammar-sources/hcl-upstream.json) · [tm-grammars JSON](mpl-grammar-sources/hcl-tm-grammars.json) | [MPL-2.0](mpl-grammar-sources/LICENSE-hashicorp-syntax.txt) |
| Terraform | [固定提交](https://github.com/hashicorp/syntax/blob/cc2b4d4fe389f14b8a13937f4e0d7b2811b57588/syntaxes/terraform.tmGrammar.json) | [上游原始 JSON](mpl-grammar-sources/terraform-upstream.json) · [tm-grammars JSON](mpl-grammar-sources/terraform-tm-grammars.json) | [MPL-2.0](mpl-grammar-sources/LICENSE-hashicorp-syntax.txt) |
| BIRD 2 | [固定提交](https://github.com/bird-chinese-community/BIRD-tm-language-grammar/blob/42fec06af41a569aa4c7d055ed9751603354b5e4/grammars/bird2.tmLanguage.json) | [上游原始 JSON](mpl-grammar-sources/bird2-upstream.json) · [tm-grammars JSON](mpl-grammar-sources/bird2-tm-grammars.json) | [MPL-2.0](mpl-grammar-sources/LICENSE-bird2-grammar.txt) |

### 其它固定版本许可

- Apex 使用[固定提交的 Salesforce 许可证](https://github.com/forcedotcom/apex-tmLanguage/blob/611becc66c4553876ac6fd0287f57135581e2e59/LICENSE)。该文件列出 BSD 三条款，适用于修改及未另行标注的内容。[随附文本](LICENSE-apex-tmlanguage.txt)
- Wolfram 使用[固定提交的 Wolfram Research 许可证](https://github.com/WolframResearch/vscode-wolfram/blob/8b55fb1724d971a303120b3f5b981d654c308c59/LICENSE)。[随附文本](LICENSE-wolfram-grammar.txt)

DiffsHub 改编代码、Pierre 图标和 Geist 字体的声明见 [Pierre 许可](../LICENSE-pierre.txt) 和 [Geist 许可](../LICENSE-geist.txt)。
