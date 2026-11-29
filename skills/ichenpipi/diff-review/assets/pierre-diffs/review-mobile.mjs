/**
 * 将同一个文件树在桌面侧栏和手机弹层之间切换。
 * @param {MediaQueryList} compact 紧凑审阅视口条件
 * @returns {function(): void} 关闭手机文件面板
 */
export function setupMobileReview(compact) {
    const review = document.querySelector('.review');
    const sidebar = document.querySelector('.files');
    const main = review.querySelector('main');
    const drawer = document.querySelector('#files-drawer');
    const trigger = document.querySelector('#file-drawer-open');
    const dismiss = document.querySelector('#file-drawer-close');
    const stats = document.querySelector('#diff-stats');
    let desktopStatsOpen = stats.open;

    /**
     * 关闭打开的文件面板，由浏览器恢复工具栏焦点。
     */
    function closeDrawer() {
        if (drawer.open) {
            drawer.close();
        }
    }

    /**
     * 在跨越布局断点时移动侧栏，保留树选区、搜索和筛选。
     */
    function syncDrawer() {
        if (compact.matches && sidebar.parentElement !== drawer) {
            desktopStatsOpen = stats.open;
            drawer.append(sidebar);
        } else if (!compact.matches && sidebar.parentElement === drawer) {
            closeDrawer();
            review.insertBefore(sidebar, main);
            stats.open = desktopStatsOpen;
        }
    }

    syncDrawer();
    compact.addEventListener('change', syncDrawer);

    // 模态弹层提供焦点限制和 Escape 关闭。每次打开时优先留空间给文件树。
    trigger.addEventListener('click', () => {
        stats.open = false;
        drawer.showModal();
        trigger.setAttribute('aria-expanded', 'true');
    });
    dismiss.addEventListener('click', closeDrawer);
    drawer.addEventListener('close', () => {
        trigger.setAttribute('aria-expanded', String(drawer.open));
    });

    // 点击遮罩时关闭。旧版 WebKit 没有 closedby="any" 的轻触关闭行为。
    drawer.addEventListener('click', (event) => {
        if (event.target !== drawer) {
            return;
        }

        const bounds = drawer.getBoundingClientRect();
        if (
            event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom
        ) {
            closeDrawer();
        }
    });
    return closeDrawer;
}
