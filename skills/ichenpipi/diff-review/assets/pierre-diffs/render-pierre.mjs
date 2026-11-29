import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { getFiletypeFromFileName, parsePatchFiles } from '@pierre/diffs';
import { bundledLanguagesInfo } from 'shiki/langs';
import { fullFileKey, parseFilePatch } from './review-full-files.mjs';

/** 离线报告按纯文本显示的语法标识。 */
const plainTextLanguageIds = new Set([
    // 锁定版本按 GPL-3.0 分发的语法。
    'ada', 'gnuplot', 'nginx', 'org', 'racket',
    // 固定版本的再分发授权尚未核实。
    'apl', 'dax', 'dream-maker', 'tcl',
]);

/** 浏览器使用的纯文本语法标识及其别名。 */
const plainTextLanguages = bundledLanguagesInfo
    .filter(({ id }) => plainTextLanguageIds.has(id))
    .flatMap(({ id, aliases = [] }) => [id, ...aliases]);

/**
 * 返回 HTML 内容安全策略使用的脚本哈希。
 * @param {string|Uint8Array} script 脚本原文
 * @returns {string} 内容安全策略的哈希源
 */
function scriptHash(script) {
    return "'sha256-" + createHash('sha256').update(script).digest('base64') + "'";
}

/**
 * 限制报告中 Shiki 的语法加载表，只包含差异使用的语法及其别名。
 * @param {string} patch 报告使用的 Git 补丁
 * @returns {import('esbuild').Plugin} 为浏览器构建提供语法加载表的插件
 */
function reportLanguages(patch) {
    const used = new Set();
    for (const { files } of parsePatchFiles(patch, { throwOnError: true })) {
        for (const file of files) {
            used.add(file.lang ?? getFiletypeFromFileName(file.name));
            used.add(file.lang ?? getFiletypeFromFileName(file.prevName ?? file.name));
        }
    }

    const loaders = [];
    for (const { id, aliases = [] } of bundledLanguagesInfo) {
        const names = [id, ...aliases];
        if (!plainTextLanguageIds.has(id) && names.some((name) => used.has(name))) {
            const modulePath = JSON.stringify('@shikijs/langs/' + id);
            loaders.push(...names.map((name) => JSON.stringify(name) + ': () => import(' + modulePath + ')'));
        }
    }

    return {
        name: 'report-languages',
        /**
         * 提供当前报告的虚拟语法模块，由 esbuild 载入原有语法依赖。
         * @param {import('esbuild').PluginBuild} context 构建上下文
         */
        setup(context) {
            context.onResolve({ filter: /^shiki\/langs$/ }, () => ({
                path: 'report-languages', namespace: 'report-languages',
            }));
            context.onLoad({ filter: /.*/, namespace: 'report-languages' }, () => ({
                contents: 'export const bundledLanguages = {' + loaders.join(',') + '};',
                resolveDir: fileURLToPath(new URL('.', import.meta.url)),
            }));
        },
    };
}

/**
 * 让直接加载和其他语法内的引用都使用同一份 MIT GLSL 语法。
 * @returns {import('esbuild').Plugin} 为 GLSL 导入提供本地语法的插件
 */
function reportGlsl() {
    const original = fileURLToPath(new URL('node_modules/@shikijs/langs/dist/glsl.mjs', import.meta.url));
    const replacement = fileURLToPath(new URL('grammars/glsl.mjs', import.meta.url));
    return {
        name: 'report-glsl',
        /**
         * 替换 GLSL 公共入口和 Shiki 语法包中的 GLSL 相对导入。
         * @param {import('esbuild').PluginBuild} context 构建上下文
         */
        setup(context) {
            context.onResolve({ filter: /^(?:@shikijs\/langs\/glsl|\.\/glsl\.mjs)$/ }, (args) => {
                if (args.path === '@shikijs/langs/glsl' || resolve(args.resolveDir, args.path) === original) {
                    return { path: replacement };
                }
            });
        },
    };
}

const input = readFileSync(0, 'utf8');
const fullFilesMode = process.argv[5];
const receivesContext = fullFilesMode === '--full-files' || fullFilesMode === '--auto-full-files';
const { patch, fullPatch } = receivesContext ? JSON.parse(input) : { patch: input };

// 将浏览器组件打包进报告。压缩语法高亮数据以控制 HTML 文件大小。
const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
    entryPoints: [fileURLToPath(new URL('review-pierre.mjs', import.meta.url))],
    bundle: true,
    // 主题目录仍按原标识加载，离线产物使用 MIT 授权的替代配色。
    alias: {
        '@shikijs/themes/aurora-x': fileURLToPath(new URL('aurora-theme.mjs', import.meta.url)),
    },
    format: 'iife',
    platform: 'browser',
    minify: true,
    write: false,
    legalComments: 'none',
    plugins: [reportLanguages(patch), reportGlsl()],
});
const bundle = outputFiles[0].contents;
const compressedBundle = gzipSync(bundle).toString('base64');
const language = process.argv[2] === 'zh-CN' ? 'zh-CN' : 'en';
// 标题来自调用方，只作为 HTML 文本显示。
const title = process.argv[3];
const reviewTitle = (title ? 'Diff Review - ' + title : '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const loadError = language === 'zh-CN' ? '无法加载离线审阅组件。' : 'Unable to load the offline reviewer.';
const bootstrap = [
    "/** 读取指定的内嵌 gzip 文本。 */",
    "async function readCompressedText(id) {",
    "    const encoded = document.getElementById(id).textContent;",
    "    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));",
    "    const source = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));",
    "    return await new Response(source).text();",
    "}",
    "try {",
    "    const viewer = await readCompressedText('viewer-bundle');",
    "    const script = document.createElement('script');",
    "    script.textContent = viewer;",
    "    document.body.append(script);",
    "} catch (error) {",
    "    const status = document.querySelector('#report-status');",
    "    status.removeAttribute('data-loading');",
    "    status.querySelector('#report-status-message').textContent = " + JSON.stringify(loadError) + ";",
    "    console.error(error);",
    "}",
].join('\n');

/**
 * 以文件为单位压缩完整上下文。标题和索引可用于发现两次比较之间发生的快照变动。
 * @param {string} patch 普通差异补丁
 * @param {string} fullPatch 含完整上下文的补丁
 * @returns {Record<string, string>} 文件标识与压缩补丁
 */
function packFullFiles(patch, fullPatch) {
    const compact = patch.split(/(?=^diff --git )/m);
    const complete = fullPatch.split(/(?=^diff --git )/m);
    if (compact.length !== complete.length) {
        throw new Error('Review snapshots changed while building full file context.');
    }

    const files = Object.create(null);
    for (const [index, section] of compact.entries()) {
        const fullSection = complete[index];
        if (section === fullSection) {
            continue;
        }

        // 两个补丁的 Git 文件头应一致，只有正文上下文不同。
        if (section.split('\n@@ ', 1)[0] !== fullSection.split('\n@@ ', 1)[0]) {
            throw new Error('Review snapshots changed while building full file context.');
        }
        files[fullFileKey(parseFilePatch(section))] = gzipSync(fullSection).toString('base64');
    }
    return files;
}

/**
 * 序列化报告中的 JSON，转义小于号，防止正文结束 HTML 数据块。
 * @param {object} data 要嵌入报告的数据
 * @returns {string} 可嵌入 HTML 的 JSON
 */
function serializeReviewData(data) {
    return JSON.stringify(data).replaceAll('<', '\\u003c');
}

/**
 * 从体积最小的文件开始，选择预算内可嵌入的全文。
 * @param {Record<string, string>} files 文件标识与压缩补丁
 * @param {number} budget 允许增加的 UTF-8 字节数
 * @returns {Record<string, string>} 可以嵌入报告的文件
 */
function selectFullFiles(files, budget) {
    const candidates = Object.entries(files).map(([key, data]) => {
        const bytes = Buffer.byteLength(serializeReviewData({ [key]: data })) - 2;
        return { key, data, bytes };
    }).sort((left, right) => left.bytes - right.bytes);

    // 预留新增属性的外壳。按报告使用的 JSON 编码计算键和值的字节数。
    let remaining = budget - Buffer.byteLength(',"fullFiles":{}');
    let separatorBytes = 0;
    const selected = Object.create(null);
    for (const { key, data, bytes } of candidates) {
        const cost = bytes + separatorBytes;
        if (cost > remaining) {
            break;
        }
        selected[key] = data;
        remaining -= cost;
        separatorBytes = 1;
    }
    return selected;
}

const reviewData = { patch, sourceLocation: JSON.parse(process.argv[4] || 'null'), plainTextLanguages };
const policy = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; script-src " +
    scriptHash(bootstrap) + ' ' + scriptHash(bundle);
const template = readFileSync(new URL('review-pierre.html', import.meta.url), 'utf8');
// 页头、加载画面和浏览器标签页共用内嵌图标，以便单文件离线查看。
const viewerIcon = readFileSync(new URL('review-mark.svg', import.meta.url)).toString('base64');
const icons = readFileSync(new URL('review-icons.svg', import.meta.url), 'utf8');
// 将 DiffsHub 使用的 Geist 字体嵌入离线报告，保留其 OFL 许可证。
const fonts = [
    ['Geist Review', 'Geist-Variable.woff2'],
    ['Geist Mono Review', 'GeistMono-Variable.woff2'],
];
const fontStyles = fonts.map(([family, file]) => {
    const data = readFileSync(new URL(file, import.meta.url)).toString('base64');
    return '@font-face{font-family:"' + family + '";src:url("data:font/woff2;base64,' + data +
        '") format("woff2");font-weight:100 900;font-display:swap}';
}).join('\n');
const chromeStyles = readFileSync(new URL('review-chrome.css', import.meta.url), 'utf8');

const reportTemplate = template
    .replaceAll('REVIEW_ICON_URL', 'data:image/svg+xml;base64,' + viewerIcon)
    .replace('<title>Diff Review - Pierre Diffs</title>', () => '<title>' + (reviewTitle || 'Diff Review - Pierre Diffs') + '</title>')
    .replace('<h1>Diff Review</h1>', () => '<h1>' + (reviewTitle || 'Diff Review') + '</h1>')
    .replace('<html lang="en">', () => '<html lang="' + language + '">')
    .replace('>Loading...</p>', () => language === 'zh-CN' ? '>正在加载...</p>' : '>Loading...</p>')
    .replace('<!-- REVIEW_STYLES -->', () => '<style>\n' + fontStyles + '\n' + chromeStyles + '\n</style>')
    .replace('<!-- REVIEW_ICONS -->', () => icons)
    .replace('<!-- REVIEW_CSP -->', () => '<meta http-equiv="Content-Security-Policy" content="' + policy + '">');

/**
 * 生成包含查看器和审阅数据的单份离线 HTML。
 * @param {object} data 要嵌入报告的审阅数据
 * @returns {string} 可独立打开的 HTML
 */
function renderReport(data) {
    return reportTemplate.replace('<!-- REVIEW_DATA -->', () => [
        '<script type="application/json" id="review-data">' + serializeReviewData(data) + '</script>',
        '<script type="application/octet-stream" id="viewer-bundle">' + compressedBundle + '</script>',
        '<script type="module">' + bootstrap + '</script>',
    ].join('\n'));
}

let report;
if (fullFilesMode === '--full-files') {
    report = renderReport({ ...reviewData, fullFiles: packFullFiles(patch, fullPatch) });
} else {
    report = renderReport(reviewData);
    if (fullFilesMode === '--auto-full-files') {
        // 以精简报告的实际体积为基线，同时限制全文增量和加全文后的总量。
        const budget = Math.min(1024 ** 2, 4 * 1024 ** 2 - Buffer.byteLength(report));
        if (budget > 0) {
            const fullFiles = selectFullFiles(packFullFiles(patch, fullPatch), budget);
            if (Object.keys(fullFiles).length > 0) {
                report = renderReport({ ...reviewData, fullFiles });
            }
        }
    }
}
process.stdout.write(report);
