import { createThemeCatalog } from '@pierre/theming';
import { colorUtils, normalizeThemeColors } from '@pierre/theming/color';
import { themes } from '@pierre/theming/themes';
import { themeToTreeStyles } from '@pierre/trees';
import { text } from './review-language.mjs';

/** 使用 Pierre 的浅色与深色标准主题。 */
const catalog = createThemeCatalog({
    themes,
    defaultLightThemeName: 'pierre-light',
    defaultDarkThemeName: 'pierre-dark',
});

/**
 * 返回主题菜单展示的名称。
 * @param {string} name 主题目录中的内部标识
 * @returns {string} 对应实际配色的菜单名称
 */
function themeDisplayName(name) {
    return name === 'aurora-x' ? 'Aurora' : name;
}

/**
 * 设置按钮当前使用的 Pierre 图标。
 * @param {Element} control 图标所在的控件
 * @param {string} name 本页图标集中的图标名称
 */
export function setIcon(control, name) {
    control.querySelector('use').setAttribute('href', '#review-' + name);
}

/**
 * 将主题应用到报告外框及文件树。
 * @param {import('@pierre/theming').ThemeLike} theme 已加载的 Pierre 或 Shiki 主题
 * @param {HTMLElement} treeHost 文件树外框
 */
function applyChrome(theme, treeHost) {
    // 根据 DiffsHub 的菜单、边框与悬停色配比生成界面颜色。
    // 来源为 Pierre Computer Company 的 Apache-2.0 开源实现，见 LICENSE-pierre.txt。
    const colors = normalizeThemeColors(theme).colors;
    const background = colors['sideBar.background'] ?? theme.bg ?? 'Canvas';
    const foreground = colorUtils.pickReadableForeground(background, [
        theme.colors?.['sideBar.foreground'],
        theme.colors?.['editor.foreground'],
        theme.fg,
    ]) ?? 'CanvasText';
    const root = document.documentElement;
    root.style.colorScheme = theme.type;
    root.style.setProperty('--chrome-bg', background);
    root.style.setProperty('--chrome-fg', foreground);
    const editorBackground = colors['editor.background'] ?? background;
    const editorForeground = colors['editor.foreground'] ?? foreground;
    const candidate = theme.colors?.descriptionForeground;
    let muted = colorUtils.deriveMutedFg(foreground, background);
    if (candidate) {
        const composited = colorUtils.compositeOverBg(candidate, background) ?? candidate;
        const mutedLuminance = colorUtils.relativeLuminance(composited);
        const backgroundLuminance = colorUtils.relativeLuminance(background);
        if (
            mutedLuminance == null || backgroundLuminance == null ||
            colorUtils.contrastRatio(backgroundLuminance, mutedLuminance) >= 4.5
        ) {
            muted = candidate;
        }
    }
    const border = 'color-mix(in srgb, ' + foreground + ' 22%, ' + background + ')';
    const editorDark = colorUtils.isDarkSurface(editorBackground, editorForeground);
    root.style.setProperty('--chrome-muted', muted);
    root.style.setProperty('--diff-separator', colorUtils.surfacesMatch(editorBackground, background)
        ? border
        : 'color-mix(in srgb, ' + editorForeground + ' 22%, ' + editorBackground + ')');
    root.style.setProperty('--scrollbar-track', editorBackground);
    root.style.setProperty('--scrollbar-thumb', 'color-mix(in lab, ' + editorBackground +
        (editorDark ? ' 80%, white)' : ' 85%, black)'));

    root.style.setProperty('--divider', 'color-mix(in srgb, ' + foreground + ' 22%, ' + background + ')');
    root.style.setProperty('--surface', 'color-mix(in srgb, ' + foreground + ' 7%, ' + background + ')');
    root.style.setProperty('--surface-border', 'color-mix(in srgb, ' + foreground + ' 18%, ' + background + ')');
    root.style.setProperty('--surface-hover', 'color-mix(in srgb, ' + foreground + ' 14%, ' + background + ')');
    root.style.setProperty('--surface-selected', 'color-mix(in srgb, ' + foreground + ' 20%, ' + background + ')');

    // 文件树使用 Pierre Trees 的主题映射，包括文件状态和选择状态。
    treeHost.style.cssText = '';
    for (const [property, value] of Object.entries(themeToTreeStyles(theme))) {
        if (property.startsWith('--')) {
            treeHost.style.setProperty(property, value);
        } else {
            treeHost.style[property] = value;
        }
    }
}

/**
 * 将主题的浅色和深色选择接到页面与差异组件。
 * @param {HTMLElement} treeHost 文件树外框
 * @param {function({theme: {light: string, dark: string}, themeType: string}): void} onThemeChange 差异主题更新回调
 */
export function setupThemeMenu(treeHost, onThemeChange) {
    const trigger = document.querySelector('#theme-toggle');
    const menu = document.querySelector('#theme-menu');
    const main = document.querySelector('#theme-main');
    const picker = document.querySelector('#theme-picker');
    const back = document.querySelector('#theme-back');
    const choices = document.querySelector('#theme-choices');
    const reset = document.querySelector('#theme-reset');
    const systemPreference = matchMedia('(prefers-color-scheme: dark)');
    const palette = { light: catalog.defaultLightThemeName, dark: catalog.defaultDarkThemeName };
    let mode = 'system';
    let requestedTheme;
    let pickerScheme;

    /**
     * 更新主题按钮、外框以及代码差异区使用的主题。
     */
    async function refreshTheme() {
        const scheme = mode === 'system' ? (systemPreference.matches ? 'dark' : 'light') : mode;
        const name = palette[scheme];
        requestedTheme = name;
        setIcon(trigger, 'theme-' + mode);
        for (const button of main.querySelectorAll('[data-mode]')) {
            button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
        }
        document.querySelector('#light-theme-name').textContent = themeDisplayName(palette.light);
        document.querySelector('#dark-theme-name').textContent = themeDisplayName(palette.dark);
        reset.hidden = palette.light === catalog.defaultLightThemeName && palette.dark === catalog.defaultDarkThemeName;

        // 两个调色板分别保存。只有最后请求的主题可以改变外框颜色。
        onThemeChange({ theme: { ...palette }, themeType: scheme });
        const theme = await catalog.getTheme(name).load();
        if (requestedTheme === name) {
            applyChrome(theme, treeHost);
        }
    }

    /**
     * 返回主题菜单首页。
     */
    function showMain() {
        picker.hidden = true;
        main.hidden = false;
    }

    /**
     * 在同一菜单面板显示可用于指定颜色模式的全部主题。
     * @param {'light'|'dark'} scheme 主题的颜色模式
     */
    function showPicker(scheme) {
        pickerScheme = scheme;
        back.textContent = '‹ ' + text(scheme === 'light' ? 'Light themes' : 'Dark themes');
        choices.replaceChildren();
        for (const name of catalog.getThemeNames({ colorScheme: scheme })) {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'theme-option';
            const label = document.createElement('span');
            label.textContent = themeDisplayName(name);
            option.title = label.textContent;
            option.append(label);
            option.setAttribute('aria-pressed', String(name === palette[scheme]));
            option.addEventListener('click', () => {
                palette[scheme] = name;
                showMain();
                refreshTheme();
                main.querySelector('[data-palette="' + scheme + '"]').focus();
            });
            choices.append(option);
        }
        main.hidden = true;
        picker.hidden = false;
        back.focus();
        choices.querySelector('[aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
    }

    // 主题目录和所有色板来自已经打包到报告的本地依赖。
    main.addEventListener('click', (event) => {
        const control = event.target.closest('button');
        if (!control) {
            return;
        }
        if (control.dataset.mode) {
            mode = control.dataset.mode;
            refreshTheme();
        } else if (control.dataset.palette) {
            showPicker(control.dataset.palette);
        } else if (control === reset) {
            palette.light = catalog.defaultLightThemeName;
            palette.dark = catalog.defaultDarkThemeName;
            main.querySelector('[data-mode="' + mode + '"]').focus();
            refreshTheme();
        }
    });
    back.addEventListener('click', () => {
        showMain();
        main.querySelector('[data-palette="' + pickerScheme + '"]').focus();
    });
    menu.addEventListener('toggle', (event) => {
        if (event.newState === 'closed') {
            showMain();
        }
    });
    systemPreference.addEventListener('change', refreshTheme);
    return refreshTheme();
}
