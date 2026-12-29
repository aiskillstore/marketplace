"""Content, visual style and lyric selection. No generation or automatic choices."""
import copy
import hashlib
import json
from pathlib import Path

CONTENT = {
    'people': {'name': '人物', 'direction': '以用户确认的授权人物素材或写实人物镜头为主；不要求原曲驱动演唱口型',
               'check': '人物身份、服装、道具、人数需人工复核'},
    'animation': {'name': '动画', 'direction': '以用户确认的动画角色、插画或风格化素材为主；不自动新增角色或故事',
                  'check': '角色外观和跨镜风格需人工复核；动画是内容方向，不是新动画生成引擎'},
    'landscape': {'name': '风景氛围', 'direction': '以用户确认的自然、城市、建筑、光影或抽象氛围画面为主；不自动加入人物',
                  'check': '地点、场景、光线和视觉节奏需人工复核'},
    'text': {'name': '文字主导', 'direction': '以已确认歌词或文字为主要视觉，使用已有背景和可控后期文字层，不依赖模型生成准确文字',
             'check': '文字原文、时间码、字体覆盖与布局需核对；不承诺3D字效或逐词同步'}
}
VISUAL = {
    'unspecified': {'name': '未指定', 'direction': '不附加未要求的视觉风格'},
    'realistic': {'name': '写实', 'direction': '自然材质与真实空间关系；不自动加入人物'},
    'cinematic': {'name': '电影感', 'direction': '用确认的景别、光线和镜头运动表达情绪；不自动新增剧情'},
    'y2k': {'name': 'Y2K', 'direction': '糖果色、镜面银、潮流材质与排版留白；装饰文字不是准确歌词'},
    'kpop': {'name': 'Kpop', 'direction': '时尚造型、闪光、拼贴或定格视觉；不默认加入偶像人物、编舞或演唱口型'},
    'illustration': {'name': '插画', 'direction': '采用用户确认的插画语言与配色，不自动新增人物'},
    '3d': {'name': '3D', 'direction': '采用用户确认的三维视觉方向；不是3D工程、字形准确或口型保证'},
    'custom': {'name': '自定义', 'direction': ''}
}
LYRICS = {
    'none': {'name': '不加歌词', 'implemented': True},
    'line': {'name': '行级歌词', 'implemented': True, 'requires': '原曲、已校准LRC和覆盖字符的合法字体'},
    'custom': {'name': '其他文字效果待确认', 'implemented': False}
}


def catalog():
    return {'content_types': copy.deepcopy(CONTENT), 'visual_styles': copy.deepcopy(VISUAL),
            'lyric_modes': copy.deepcopy(LYRICS), 'generation_tasks': 0,
            'note': '内容方向不是四条独立实测生成生产线；视觉风格与歌词分开选择'}


def resolve(data):
    if not isinstance(data, dict):
        raise ValueError('制作简报须为对象')
    result = copy.deepcopy(data)
    kind = result.get('content_type')
    if kind not in CONTENT:
        raise ValueError('需明确内容类型：人物／动画／风景氛围／文字主导；不根据风格猜测')
    visual = result.get('visual_style', 'unspecified')
    lyric = result.get('lyric_mode', 'none')
    if visual not in VISUAL or lyric not in LYRICS:
        raise ValueError('视觉风格或歌词方式不合法')
    supporting = result.get('supporting_content', [])
    if not isinstance(supporting, list) or any(x not in CONTENT for x in supporting) or len(set(supporting)) != len(supporting):
        raise ValueError('穿插类型须为不重复的内容类型列表')
    for key in ('custom_visual', 'text_source', 'purpose', 'requirements'):
        if key in result and not isinstance(result[key], str):
            raise ValueError(key + '须为文字')
    if visual == 'custom' and not result.get('custom_visual', '').strip():
        raise ValueError('自定义视觉风格需明确描述')
    if result.get('lip_sync') not in (None, False, 'not_required', 'not_supported'):
        raise ValueError('原曲驱动精准演唱口型未接入，不能通过内容选择开放')
    result.update(visual_style=visual, lyric_mode=lyric, supporting_content=supporting,
                  lip_sync='not_supported', generation_tasks=0)
    result['content_name'] = CONTENT[kind]['name']
    result['visual_name'] = VISUAL[visual]['name']
    result['lyric_name'] = LYRICS[lyric]['name']
    result['visual_direction'] = result['custom_visual'].strip() if visual == 'custom' else VISUAL[visual]['direction']
    result['direction'] = CONTENT[kind]['direction']
    if visual != 'unspecified':
        result['direction'] += '；' + result['visual_direction']
    result['review_requirements'] = [CONTENT[kind]['check']]
    result['pending'] = []
    if lyric == 'custom':
        result['pending'].append('其他文字效果需确认具体需求及可用实现；本版不自动降成行级歌词')
    if (kind == 'text' or 'text' in supporting) and lyric == 'none' and not result.get('text_source', '').strip():
        result['pending'].append('文字主导需提供真实文字或改选行级歌词；不自动写歌词或填空栏目')
    if (kind == 'text' or 'text' in supporting) and lyric == 'none' and result.get('text_source', '').strip() and result.get('text_in_assets_confirmed') is not True:
        result['pending'].append('非歌词文字须先准备并确认含准确文字的已有画面；本版不自动合成任意文字或估算歌词时间')
    if lyric == 'line':
        result['review_requirements'].append('行级歌词须原曲与已校准LRC，字体覆盖，不能用猜测时间冒充同步')
    result['confirmed'] = data.get('confirmed') is True
    if not result['confirmed']:
        result['pending'].append('制作简报尚需用户确认；不触发生成或扩大范围')
    return result


def selected(data, has_audio):
    result = resolve(data)
    if result['pending']:
        raise ValueError('；'.join(result['pending']))
    if result['lyric_mode'] == 'line' and not has_audio:
        raise ValueError('只有歌词不能生成原曲同步视频：需歌曲音频与已校准LRC；可另确认无音乐文字短片')
    return result


def identity(brief):
    if not brief:
        return None
    return hashlib.sha256(json.dumps(brief, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


def shot_content(brief, authored=None):
    if not brief:
        return None
    kind = (authored or {}).get('content_type', brief['content_type'])
    if kind not in [brief['content_type'], *brief.get('supporting_content', [])]:
        raise ValueError('镜头内容类型未在简报中确认，不自动加入人物或切换主线')
    return kind


def write_brief(data, output):
    row = resolve(data)
    target = Path(output).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open('x', encoding='utf-8') as f:
        json.dump(row, f, ensure_ascii=False, indent=2)
    return {'file': str(target), 'brief': row, 'generation_tasks': 0}


def validate_timeline(project, timeline):
    """Recheck actual embedded choices, not only a caller-supplied hash."""
    brief = project.get('creative_brief')
    if not brief:
        if timeline.get('creative_brief') or timeline.get('creative_brief_sha256'):
            raise ValueError('旧项目与新内容简报不匹配')
        return None
    normalized = selected(brief, bool(project.get('audio')))
    if identity(normalized) != identity(brief):
        raise ValueError('制作简报方向未规范化，重新规划分镜')
    digest = identity(normalized)
    if project.get('creative_brief_sha256') != digest or timeline.get('creative_brief_sha256') != digest or identity(timeline.get('creative_brief')) != digest:
        raise ValueError('项目、嵌入简报与时间线身份不一致')
    for shot in timeline.get('shots', []):
        kind = shot_content(normalized, shot)
        if shot.get('content_type') != kind or shot.get('visual_style') != normalized['visual_style'] or shot.get('lyric_mode') != normalized['lyric_mode'] or shot.get('creative_brief_sha256') != digest:
            raise ValueError('镜头内容、视觉或歌词身份与确认简报不符')
    if normalized['lyric_mode'] == 'none' and (timeline.get('lyrics') or timeline.get('lyrics_style')):
        raise ValueError('不加歌词的简报不能渲染歌词层')
    if normalized['lyric_mode'] == 'line':
        if not timeline.get('audio') or timeline.get('lyrics_style') != 'flat_fade':
            raise ValueError('行级歌词缺少原曲或合法文字方案')
        if any(line.get('confirmed') is not True for line in timeline.get('lyrics', [])):
            raise ValueError('歌词时间码未经确认')
    return normalized
