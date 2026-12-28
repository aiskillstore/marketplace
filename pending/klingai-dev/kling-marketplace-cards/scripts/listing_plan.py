"""Offline listing plans. No credentials, network calls, orders or retries."""
import argparse
import json
from pathlib import Path

MODULES = {
    "main": ("白底主图", "商品居中，白色背景，轮廓和包装完整，去掉外部道具和多余装饰，不添加角标。"),
    "benefit": ("商品卖点图", "用近景展示一个有证据支持的卖点，保留一侧文字区，不把卖点写在包装上。"),
    "detail": ("材质细节图", "只放大参考照片中已经可见的纹理和连接处，无法判断的材质或结构不补画。"),
    "scene": ("商品场景图", "把商品放进符合实际用途的生活场景，保持真实比例，避免道具遮挡或暗示赠品。"),
    "page": ("详情页横幅", "横版构图，用真实商品轮廓和环境光形成视觉焦点，另一侧留出完整的标题区。"),
    "size": ("尺寸图底图", "保留有尺寸依据的可见正面，留出标线区，标线、数值和单位后期按原文叠加。"),
    "pack": ("包装清单图", "按已确认的装箱清单摆放有照片依据的商品和配件，数量与配色逐件对应，不额外添加赠品。"),
    "video": ("商品展示视频", "0–2 秒保持原构图，让侧光扫过商品。2–4 秒缓慢推近到首帧中清晰可见的细节。最后 1 秒定住，保持商标、包装和比例不变，不凭空旋转到未展示的一面。")
}
SETS = {
    "set": ("main","benefit","detail","scene","page"),
    "launch": ("main","benefit","detail","scene","page","video"),
    "detail": ("page","benefit","detail","scene"),
    "video": ("video",),
}
CHANNEL = {
    "taobao":"淘宝或天猫。首屏看清商品，再用一张图解释一个卖点。移动端检查文字大小。",
    "jd":"京东。主图对照实际售卖规格，细节和配件逐项核实。",
    "amazon":"Amazon Listing。主图与 A+ 模块分开，核实站点、类目和模块尺寸后再排版。",
    "shopify":"Shopify。区分商品图库与页面横幅，按主题实际裁切区保留主体。",
    "custom":"按用户提供的平台、站点和类目核实尺寸、裁切和文字要求。"
}

def clean(raw):
    raw = raw.strip()
    if not raw or len(raw)>300 or any(ord(c)<32 for c in raw):
        raise argparse.ArgumentTypeError("请输入 1–300 字单行内容。")
    return raw

def main():
    ap=argparse.ArgumentParser(description="离线生成素材清单和提示词草案，需人工确认后逐项预览。")
    ap.add_argument("--product",required=True,type=clean)
    ap.add_argument("--platform",choices=tuple(CHANNEL),default="custom")
    ap.add_argument("--set",dest="bundle",choices=tuple(SETS),default="set")
    ap.add_argument("--only",choices=tuple(MODULES),action="append",help="只规划明确选定的模块，可重复。")
    for option in ("selling-point","dimensions","packing","keep","change"):
        ap.add_argument("--"+option,type=clean)
    ap.add_argument("--out",required=True,type=Path)
    a=ap.parse_args()
    requested=list(dict.fromkeys(a.only or SETS[a.bundle]))
    if a.change and len(requested)!=1:ap.error("返修请用 --only 指定一个模块，另选新目录。")
    if a.out.exists():ap.error("输出目录已存在，请选新目录以保留现有版本。")
    brief={"benefit":a.selling_point,"size":a.dimensions,"pack":a.packing}
    needs={"benefit":"卖点和可核实依据","size":"尺寸原文、单位和测量依据","pack":"真实装箱清单及配件照片"}
    report=dict(product=a.product,platform=a.platform,platform_review=CHANNEL[a.platform],
                status="仅方案，未生成媒体",generation_tasks=0,modules=[])
    prompts={}
    for m in requested:
        name,instruction=MODULES[m]
        item=dict(id=m,name=name,action="animate" if m=="video" else "image",
                  reference="已确认的首帧" if m=="video" else "同一 SKU 的实拍参考",
                  keep=a.keep or "款式、颜色、结构、包装和标识",change=a.change,
                  exact_copy=brief.get(m),review="检查商品一致性、事实依据和平台规格，精确文字单独排版。")
        if m in brief and not brief[m]:
            item.update(status="待补信息",missing=needs[m],prompt_file=None)
        else:
            prompt=f"商品为{a.product}。保持{item['keep']}不变。{instruction}"
            if m=='benefit':prompt+=f"本图只展示以下已核实的卖点：{a.selling_point}。"
            if m=='pack':prompt+=f"清单依据：{a.packing}。"
            if a.change:prompt+="只调整以下内容："+a.change+"。"
            if m!='video':prompt+="不生成额外文字、数字或水印。"
            item.update(status="待核对参考和提示词",prompt_file=m+".txt")
            if m=="video":item.update(duration=5,resolution="1080p")
            else:item.update(suggested_ratio="16:9" if m=="page" else "1:1")
            prompts[m+'.txt']=prompt
        report["modules"].append(item)
    a.out.mkdir(mode=0o700,parents=True,exist_ok=False)
    prompts['plan.json']=json.dumps(report,indent=2,ensure_ascii=False)
    for name,content in prompts.items():
        with (a.out/name).open('x',encoding='utf-8') as f:f.write(content+'\n')
    print(prompts["plan.json"])

if __name__=="__main__":
    main()
