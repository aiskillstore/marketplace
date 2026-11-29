import { i18n } from '@pierre/diffs';

const chinese = {
    'Loading...': '正在加载...',
    'Unable to display this review.': '无法显示此审阅报告。',
    'Review tools': '审阅工具',
    'Switch to unified layout': '切换为统一布局',
    'Switch to split layout': '切换为并排布局',
    'Collapse all': '全部折叠',
    'Expand all': '全部展开',
    'Toggle diff': '展开或折叠',
    'Copy file path': '复制文件路径',
    'Copy failed': '复制失败',
    'Show full file': '显示全文',
    'Unable to show full file': '无法显示全文',
    Theme: '主题',
    'Color mode': '颜色模式',
    Auto: '自动',
    Light: '浅色',
    Dark: '深色',
    'Light themes': '浅色主题',
    'Dark themes': '深色主题',
    'Choose a light theme': '选择浅色主题',
    'Choose a dark theme': '选择深色主题',
    'Reset to default themes': '恢复默认主题',
    'Available themes': '可选主题',
    'Display settings': '显示设置',
    Backgrounds: '背景高亮',
    'Line numbers': '行号',
    'Font size': '字号',
    'Word wrap': '自动换行',
    'Indicator style': '变更标记',
    Bars: '色条',
    Classic: '加减号',
    'No indicator': '无标记',
    'Inline highlight': '行内高亮',
    'Word groups': '词组',
    Words: '单词',
    Characters: '字符',
    None: '无',
    Language: '语言',
    'Changed files': '变更文件',
    'Open files': '打开文件列表',
    'Close files': '关闭文件列表',
    'Search files': '搜索文件',
    'Filter by status': '按状态筛选',
    'Alt-click to show only one status': '按住 Alt 单击可仅显示该状态',
    'Clear filter': '清除筛选',
    Added: '新增',
    Modified: '修改',
    Deleted: '删除',
    Renamed: '改名',
    'Contains changed files': '包含变更文件',
    'Diff Stats': '差异统计',
    Files: '文件',
    Additions: '新增行',
    Deletions: '删除行',
    Lines: '差异总行数',
    'Lines in the unified diff, including context': '统一视图中的差异行数，包含上下文',
    'File differences': '文件差异',
    'Diff content': '差异内容',
};

const diffMessages = {
    unmodifiedLines: '{count, plural, other {# 行未修改}}',
    unknownUnmodifiedLines: '另有未修改的上下文',
    expandAll: '全部展开',
    expandLine: '显示整行',
    noNewlineAtEndOfFile: '文件末尾没有换行符',
    searchPlaceholder: '查找',
    searching: '正在查找…',
    searchResultCount: '{count, plural, other {# 项结果}}',
    searchResultPosition: '第 {index} 项，共 {count} 项',
    matchCase: '区分大小写',
    wholeWord: '全字匹配',
    regularExpression: '正则表达式',
    previousMatch: '上一个匹配',
    nextMatch: '下一个匹配',
    closeSearch: '关闭查找',
};

/**
 * 获取当前报告的文案，缺少对应翻译时使用英语。
 * @param {string} key 英语文案
 * @returns {string} 当前语言的文案
 */
export function text(key) {
    return document.documentElement.lang === 'zh-CN' ? chinese[key] ?? key : key;
}

/**
 * 更新控件的可访问名称和工具提示。
 * @param {HTMLElement} element 控件
 * @param {string} key 英语文案
 */
export function labelControl(element, key) {
    const label = text(key);
    const name = element.dataset.filename ? label + ' ' + element.dataset.filename : label;
    element.setAttribute('aria-label', name);
    if (element.hasAttribute('title')) {
        element.title = label;
    }
}

/**
 * 设置报告语言，并刷新页面标签和差异组件文案。
 * @param {string} language 报告使用的语言
 */
export function setLanguage(language) {
    const locale = language === 'zh-CN' ? 'zh-CN' : 'en';
    document.documentElement.lang = locale;
    i18n.set({ locale, messages: locale === 'zh-CN' ? diffMessages : {} });

    for (const element of document.querySelectorAll('[data-i18n]')) {
        element.textContent = text(element.dataset.i18n);
    }
    for (const element of document.querySelectorAll('[data-label]')) {
        labelControl(element, element.dataset.label);
    }
    for (const element of document.querySelectorAll('[data-title]')) {
        element.title = text(element.dataset.title);
    }
    document.querySelector('#report-language').value = locale;
}
