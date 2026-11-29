import { text } from './review-language.mjs';

/**
 * 按 DiffsHub 的统计口径汇总补丁。
 * @param {import('@pierre/diffs').FileDiffMetadata[]} files 补丁中的变更文件
 * @returns {{files: number, additions: number, deletions: number, lines: number}} 差异统计
 */
function summarize(files) {
    const total = { files: files.length, additions: 0, deletions: 0, lines: 0 };
    for (const file of files) {
        total.lines += file.unifiedLineCount;
        for (const hunk of file.hunks) {
            total.additions += hunk.additionLines;
            total.deletions += hunk.deletionLines;
        }
    }
    return total;
}

/**
 * 拖动分隔线或按左右方向键时，调整桌面文件树的宽度。
 */
function setupSidebarWidth() {
    const review = document.querySelector('.review');
    const sidebar = document.querySelector('#files-pane');
    const divider = document.querySelector('#files-divider');
    let grabOffset = 0;

    /**
     * 将桌面两栏的当前宽度与上限同步给辅助技术。
     */
    function syncWidth() {
        if (divider.getClientRects().length > 0) {
            divider.setAttribute('aria-valuemax', String(Math.floor(review.clientWidth * 0.65)));
            divider.setAttribute('aria-valuenow', String(Math.floor(sidebar.getBoundingClientRect().width)));
        }
    }

    /**
     * 按 CSS 像素设置侧栏宽度，并给右侧差异区留出空间。
     * @param {number} width 请求的侧栏宽度
     */
    function setWidth(width) {
        const maxWidth = Math.floor(review.clientWidth * 0.65);
        review.style.setProperty('--sidebar-width', Math.max(220, Math.min(width, maxWidth)) + 'px');
    }

    // 记录指针与边线的距离，避免从热区边缘开始拖动时发生跳动。
    divider.addEventListener('pointerdown', (event) => {
        if (!event.isPrimary || event.button !== 0) {
            return;
        }
        grabOffset = event.clientX - sidebar.getBoundingClientRect().width;
        divider.setPointerCapture(event.pointerId);
    });
    divider.addEventListener('pointermove', (event) => {
        if (divider.hasPointerCapture(event.pointerId)) {
            setWidth(event.clientX - grabOffset);
        }
    });

    // 键盘与拖动共用宽度限制。窗口变化时，以实际布局更新读数。
    divider.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            const step = event.key === 'ArrowLeft' ? -16 : 16;
            setWidth(sidebar.getBoundingClientRect().width + step);
        }
    });
    const observer = new ResizeObserver(syncWidth);
    observer.observe(review);
    observer.observe(sidebar);
}

/**
 * 连接文件树的搜索、状态筛选和差异统计。
 * @param {import('@pierre/trees').FileTree} tree 已打开的文件树
 * @param {{path: string, status: string}[]} entries 变更路径和 Git 状态
 * @param {import('@pierre/diffs').FileDiffMetadata[]} files 完整差异列表
 * @returns {function(): void} 界面语言更新后调用的侧栏刷新函数
 */
export function setupSidebar(tree, entries, files) {
    setupSidebarWidth();
    const search = document.querySelector('#file-search');
    const filter = document.querySelector('#file-filter');
    const filters = document.querySelector('#file-filters');
    const totals = summarize(files);
    const availableStatuses = new Set(entries.map((entry) => entry.status));
    for (const choice of filters.querySelectorAll('input')) {
        choice.closest('label').hidden = !availableStatuses.has(choice.value);
    }

    /**
     * 将勾选的状态应用到文件树。未勾选时显示全部变更。
     */
    function applyFilters() {
        const selected = new Set(Array.from(filters.querySelectorAll('input:checked'), (input) => input.value));
        const visibleEntries = selected.size > 0
            ? entries.filter((entry) => selected.has(entry.status))
            : entries;
        tree.resetPaths(visibleEntries.map((entry) => entry.path));
        tree.setGitStatus(visibleEntries);
        filter.setAttribute('aria-pressed', String(selected.size > 0));
        document.querySelector('#filter-clear').disabled = selected.size === 0;
    }

    // 移开输入焦点会先关闭搜索。记下按下按钮时的状态，避免单击时又把它打开。
    // 不取消 pointerdown，WebKit 的触摸操作需要它继续合成 click。
    let searchOpenAtPointerDown;
    search.addEventListener('pointerdown', () => {
        searchOpenAtPointerDown = tree.isSearchOpen();
    });
    search.addEventListener('click', (event) => {
        const wasOpen = event.detail > 0
            ? searchOpenAtPointerDown ?? tree.isSearchOpen()
            : tree.isSearchOpen();
        searchOpenAtPointerDown = undefined;
        if (wasOpen) {
            tree.closeSearch();
        } else {
            tree.openSearch();
        }
    });

    tree.subscribe(() => {
        const pressed = String(tree.isSearchOpen());
        if (search.getAttribute('aria-pressed') !== pressed) {
            search.setAttribute('aria-pressed', pressed);
        }
    });
    // Alt/Option 单击隔离对应状态，再次单击唯一选项时恢复全部。
    filters.addEventListener('click', (event) => {
        const choice = event.target.closest('.filter-option');
        if (!event.altKey || !choice) {
            return;
        }

        event.preventDefault();
        const selected = choice.querySelector('input');
        const clear = selected.checked && filters.querySelectorAll('input:checked').length === 1;
        for (const input of filters.querySelectorAll('input')) {
            input.checked = !clear && input === selected;
        }
        applyFilters();
    });

    filters.addEventListener('change', applyFilters);
    document.querySelector('#filter-clear').addEventListener('click', () => {
        for (const input of filters.querySelectorAll('input:checked')) {
            input.checked = false;
        }
        applyFilters();
    });

    /**
     * 更新搜索、状态标签和统计数字的当前语言。
     */
    function updateSidebarLanguage() {
        tree.setLabels({
            searchPlaceholder: text('Search files'),
            containsGitStatusTitle: text('Contains changed files'),
            gitStatusTitles: {
                added: text('Added'),
                modified: text('Modified'),
                deleted: text('Deleted'),
                renamed: text('Renamed'),
            },
        });
        const format = new Intl.NumberFormat(document.documentElement.lang);
        for (const [key, value] of Object.entries(totals)) {
            document.querySelector('[data-stat="' + key + '"]').textContent = format.format(value);
        }
    }

    updateSidebarLanguage();
    return updateSidebarLanguage;
}
