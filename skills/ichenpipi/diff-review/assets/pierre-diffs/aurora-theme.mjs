/**
 * 将 Raj Joshi 的 Zed Aurora 配色移植为报告使用的 TextMate 主题。
 * 颜色和语法样式来自 MIT 授权的 Aurora。见 licenses/LICENSE-aurora.txt。
 * 来源 https://github.com/iamrajjoshi/aurora/blob/83477d4b4abc4aeca9465d9b1b56409e2cd6da97/themes/aurora.json
 * 主题目录使用 aurora-x 查找本主题，展示名称为 Aurora。
 */
export default {
    name: 'aurora-x',
    displayName: 'Aurora',
    type: 'dark',
    colors: {
        'editor.background': '#131318',
        'editor.foreground': '#ebece6',
        'sideBar.background': '#0d0d10',
        'sideBar.foreground': '#ebece6',
        'descriptionForeground': '#9a9a9e',
        'editorLineNumber.foreground': '#5a5a64',
        'editorLineNumber.activeForeground': '#ebece6',
        'editor.lineHighlightBackground': '#1e1e2640',
        'editor.selectionBackground': '#81aec640',
        'editor.findMatchHighlightBackground': '#f0fb8c40',
        'editorError.foreground': '#fc4346',
        'editorWarning.foreground': '#f0fb8c',
        'editorInfo.foreground': '#49baff',
        'editorHint.foreground': '#8be9fd',
        'gitDecoration.addedResourceForeground': '#50fb7b',
        'gitDecoration.modifiedResourceForeground': '#f0fb8c',
        'gitDecoration.deletedResourceForeground': '#fc4346',
        'terminal.ansi.green': '#50fb7b',
        'terminal.ansi.red': '#fc4346',
        'terminal.ansi.yellow': '#f0fb8c',
        'terminal.ansi.blue': '#49baff',
    },
    tokenColors: [
        // 提亮注释，使其在新增和删除行的底色上也易于阅读。
        {
            scope: ['comment', 'punctuation.definition.comment'],
            settings: { foreground: '#a8a8af', fontStyle: 'italic' },
        },
        {
            scope: ['comment.block.documentation', 'comment.line.documentation'],
            settings: { foreground: '#b3b3b9', fontStyle: 'italic' },
        },
        {
            scope: ['keyword', 'storage'],
            settings: { foreground: '#49baff' },
        },
        {
            scope: ['keyword.operator', 'punctuation.accessor'],
            settings: { foreground: '#ebece6' },
        },
        {
            scope: ['meta.preprocessor', 'keyword.control.directive'],
            settings: { foreground: '#49baff' },
        },
        {
            scope: ['constant.language.boolean'],
            settings: { foreground: '#fc4cb4' },
        },
        {
            scope: ['constant', 'variable.other.constant', 'support.constant'],
            settings: { foreground: '#fc4cb4' },
        },
        {
            scope: ['constant.numeric'],
            settings: { foreground: '#fc4cb4' },
        },
        {
            scope: ['string', 'punctuation.definition.string'],
            settings: { foreground: '#f0fb8c' },
        },
        {
            scope: ['constant.character.escape'],
            settings: { foreground: '#fc4cb4' },
        },
        {
            scope: ['string.regexp'],
            settings: { foreground: '#fc4346' },
        },
        {
            scope: ['variable'],
            settings: { foreground: '#ffb86c' },
        },
        {
            scope: ['variable.language', 'support.variable'],
            settings: { foreground: '#fc4cb4', fontStyle: 'italic' },
        },
        {
            scope: ['variable.other.property', 'variable.other.object.property'],
            settings: { foreground: '#8be9fd' },
        },
        {
            scope: ['variable.parameter'],
            settings: { foreground: '#8be9fd', fontStyle: 'italic' },
        },
        {
            scope: ['entity.name.function', 'variable.function'],
            settings: { foreground: '#50fb7b' },
        },
        {
            scope: ['support.function'],
            settings: { foreground: '#50fb7b' },
        },
        {
            scope: ['entity.name.function.constructor'],
            settings: { foreground: '#8be9fd' },
        },
        {
            scope: ['entity.name.type', 'entity.name.class', 'entity.name.struct', 'entity.name.enum'],
            settings: { foreground: '#8be9fd' },
        },
        {
            scope: ['support.type', 'support.class', 'storage.type.primitive'],
            settings: { foreground: '#8be9fd' },
        },
        {
            scope: ['entity.name.namespace', 'entity.name.module', 'entity.name.package'],
            settings: { foreground: '#ffb86c' },
        },
        {
            scope: ['support.type.property-name', 'meta.object-literal.key'],
            settings: { foreground: '#8be9fd' },
        },
        {
            scope: ['entity.name.tag'],
            settings: { foreground: '#fc4346' },
        },
        {
            scope: ['entity.other.attribute-name'],
            settings: { foreground: '#50fb7b' },
        },
        {
            scope: ['punctuation'],
            settings: { foreground: '#9a9a9e' },
        },
        {
            scope: ['entity.name.label'],
            settings: { foreground: '#49baff' },
        },
        {
            scope: ['markup.heading', 'entity.name.section'],
            settings: { foreground: '#50fb7b', fontStyle: 'bold' },
        },
        {
            scope: ['markup.inline.raw', 'markup.fenced_code.block'],
            settings: { foreground: '#f0fb8c' },
        },
        {
            scope: ['markup.italic'],
            settings: { foreground: '#f0fb8c', fontStyle: 'italic' },
        },
        {
            scope: ['markup.bold'],
            settings: { foreground: '#f0fb8c', fontStyle: 'bold' },
        },
        {
            scope: ['string.other.link.title', 'markup.underline.link'],
            settings: { foreground: '#49baff' },
        },
        {
            scope: ['string.other.link', 'meta.link.destination'],
            settings: { foreground: '#8be9fd' },
        },
    ],
};
