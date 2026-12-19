# 素材处理与印刷构图

先打开原图，找出缩小后仍能认出的特征。做多款时固定持卡人资料，分别改变取景距离、阅读方向和背面的图形用途。对比哪种办法最适合这张图。想保留全身时优先用星图，只有头像时优先用藏书票。

## 从一张图导出一组素材

从 Skill 根目录运行。输入为本地静态图片，最多 1200 万像素。示例坐标以 1024 × 1024 原图为例，需按实际图片调整。所有输出使用新路径。

```bash
python scripts/card_studio.py materials art.png --out full
python scripts/card_studio.py materials art.png --crop 300 20 780 440 --ink '#132757' --paper '#fff3d9' --pitch 6 --stroke 7 --out portrait
```

不传 `--crop` 时根据可见轮廓裁去透明空边。裁框用校正 EXIF 方向后的原图像素，顺序为左、上、右、下，不含右和下边界。后续取景始终回到原图。用 `--effect` 指定效果，可多次传入。先打开 `proof.png`，根据实际卡面尺寸选择效果。

| 素材 | 效果与适合的位置 |
| --- | --- |
| `original` | 同框原色对照，用来检查表情、手势与裁切 |
| `duotone` / `negative` | 亮暗分别映射到纸色和墨色。负片交换两色，适合背面窄幅局部 |
| `halftone` / `engraving` | 斜网点或弧形刻线，细线边缘减弱纹理。适合放大的人像，远景优先用双色 |
| `silhouette` | 按透明度填充墨色，用作错位色版、道具徽记或背面剪影 |
| `contour` / `sticker` | 空心墨色外轮廓，或原色加纸色外边。需要 OpenCV。与原图套准时四边各外扩 `stroke + 1` 个源像素，再按同一比例缩放 |

`materials.json` 记载原图文件名、SHA-256、裁框、颜色、每个文件的尺寸和补边。网距 `pitch` 为 3–64 像素，描边 `stroke` 为 1–96 像素。无透明背景的局部默认只输出前五种，显式选择后三种会报错。保留原图，勿反复处理已缩小的预览图。

## 十套双面构图

六款手绘构图内置透明示例立绘。复现示例、换图或准备发布时参见[手绘名片复用和上架校验](print-release.md)。

`grammars` 的 `printLayouts` 来自 [print-layouts.json](../grammar/print-layouts.json)。可用 `grammars --style star_atlas` 查看单款颜色、图层效果和景深。用 `print-card` 直接读取原图并调用同一处理库，跳过不需要的派生图。

| 构图 | 从原画取什么 | 两面的关系 |
| --- | --- | --- |
| `priority_mail` 优先速递，横版 | 半身、手势与轮廓，另取方形肖像 | 右侧贴纸压住斜线，左侧排字。背面做撕票联，肖像缩成邮票 |
| `screen_zine` 撞色网刊，横版 | 近景和横向识别细节，如眼神、发夹或装备 | 左侧网点和错位色版，右侧重字。背面只留一条负片和深底信息区 |
| `star_atlas` 午夜星图，竖版 | 完整轮廓和透明的单个配件 | 正面保留全身，轮廓和人物同步。背面将配件镜像组成徽记，适合翅膀和叶片，避开文字与人脸 |
| `bookplate` 蔷薇藏书票，竖版 | 可放进圆框的方形肖像，四角避开眼睛和手势 | 正面雕刻线肖像与花饰，背面将同一肖像收成小印章 |
| `orange_soda` 橘子汽水，横版 | 半身或大头像，保留发饰和手势 | 蜡笔橘片、气泡和野餐格衬托贴纸。背面用橘色双色头像 |
| `tide_journal` 潮汐手记，横版 | 优先横向伸展的全身像，另选居中的脸部 | 水彩海面与浪花分层。背面用小帆船、灯塔与邮戳式肖像 |
| `midnight_cat` 黑猫夜行，横版 | 正面取肩部以上，避开大块纯黑底 | 月光下的双色肖像与黑猫剪影。背面保留屋顶天际线 |
| `skate_notes` 速写出逃，横版 | 向右伸展的全身动作和脸部细节 | 荧光马克笔、方格纸和贴纸。背面把脸做成网点徽章 |
| `camellia_letter` 山茶花笺，竖版 | 正面圆形半身像，留出花枝压边的位置 | 水粉山茶花围住彩色肖像。背面缩成雕刻小像 |
| `bamboo_path` 竹影行旅，竖版 | 修长全身像，另取头像 | 远山、朱日、墨竹与薄雾。三字以内的常用汉字字标直排，背面横排 |

### App 换图

`print-card` 将两面的换图参数写入 `manifest.json` 的 `appPrintEffects`，离线试稿仍使用已处理的静态素材。发布可换图模板时，每面只保留一个可替换的 `hero`，将错位色版、轮廓等人物衍生层合入该面的示例图，花框与轨道等装饰保持独立。双面都绑定 `frontImageUrl`，把各自的参数写入 `cardDesign` 和 `element_schema` 的 `style.printEffect`。用 `app_print_effect(layout, side, sample_file)` 传入该面最终的示例文件名，让 App 跳过已处理的示例。换图效果由 Flutter 渲染，须用 App 检查导出。

`framing` 可取 `full` 全身、`bust` 半身、`portrait` 方形肖像或 `detail` 横向特写。`steps` 表示短边的网格数。透明立绘支持轮廓定位、`rim` 描边与 `offsetInk` 错位色版。星图背面用双色肖像，避免自动镜像用户的人脸。

在支持自动抠图的 Flutter 版本里，上传到带有效 `printEffect` 的人物层时，普通静态图片先分离前景，再按两面的取景和墨色分别渲染。透明立绘和动图跳过抠图。iOS 17 及以上用 Vision，Android 和 Windows 使用随包模型。其他平台由登录用户调用项目抠图服务。设备端失败时保留原图供编辑，网页端失败时停止上传。剪影遇到不透明原图或近景占满圆框时，改用双色保留五官。

校样请用带背景照片和插画分别换图，核对发梢、道具、手部和窄幅特写。离线 `print-card` 仍需透明立绘。既有卡面和示例图不会在浏览或导出时重新抠图。

示例 `profile.json` 如下。只用示例资料做试稿，正式交付按用户提供的信息替换。

```json
{"name":"小星","title":"插画爱好者","description":"欢迎来交换画片。","email":"star@example.com","frontImageUrl":"art.png"}
```

`name` 和透明立绘 `frontImageUrl` 必填，图片路径相对于输入资料。角色名与字标独立于持卡人姓名。选一个联系字段，顺序为邮箱、网站、电话、首个社交账号。核对 `unusedFields`，用户指定的多条联系方式、二维码或较长正文需改排或用 [compose](design-grammar.md)。不要静默省略用户要求的资料。

```bash
python scripts/card_studio.py print-card --style priority_mail --profile profile.json --character-name 星光 --wordmark ASTRA --portrait-box 300 20 780 460 --detail-box 350 20 630 300 --credit "作者及原始页面" --out mail
python scripts/card_studio.py print-card --style bookplate --profile profile.json --character-name 星光 --wordmark ASTRA --portrait-box 350 20 630 300 --credit "作者及原始页面" --out book
python scripts/card_studio.py print-sheet mail book --title "星光 / 取景对照" --out comparison.png
```

- `--portrait-box` 选头像或半身。不填时从轮廓顶部取近方形区域，需人工复核。`--detail-box` 指定邮票、负片或透明配件。不填时前两款沿用肖像，星图用圆章替代镜像配件。藏书票两面共用肖像。六款手绘构图用 `--detail-box` 选背面圆章，留住发顶和下巴，未指定时沿用肖像。
- `print-sheet` 按输入顺序展示正反面，相邻两款竖卡可并排。只用于比较构图。每款单独打开 `v2/proof.png`、150 像素图和倾斜模拟，检查网点是否吞掉五官、圆框是否切到手指、姓名和联系信息是否安全。
- 每款含 `design.json`、使用到的 `profile.json` 字段、独立 `assets/`、`layers.json`、`rules.json`、1360 和 340 像素严格校样及 `v2/card.kiraify`。文字保留为可编辑元素。程序花饰见 [print_motifs.py](../scripts/print_motifs.py)。`manifest.json` 记录取景、效果、缩放、镜像和来源。核实使用范围，记录人工复核与示例资料，避免把第三方原画装入通用 Skill。
- 六款手绘背景与前景由 [sketchbook.py](../scripts/sketchbook.py) 按固定种子绘制。人物、手绘前景和文字独立，调整景深后复核倾斜时的遮挡。半身素材换进全身框时，优先看下缘能否接上浪花、笔触或雾带。
- 六款手绘模板另含 `app-design.json`，供支持印刷效果的 App 读取。保持 `assets/` 目录和示例文件名。导入时把相对路径解析成实际资源地址，若重命名需同步修改 `sampleFile`。把换图地址写入 `frontImageUrl`，两面会各自取景。普通校样和 V2 分层导出仍用 `design.json`，其中保留已处理的示例。
- 修改稿件后按[分层校样](layered-design.md)重新导出。重渲染时加 `--rules 稿件目录/rules.json`，仅将不含文字的程序花饰排除在主体识别之外。接触文字保护区时调整框位或景深。屏幕预览模拟印刷质感，实际印制前另核出血、色彩和网纹。
