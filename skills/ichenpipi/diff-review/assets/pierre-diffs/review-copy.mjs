import { labelControl, text } from './review-language.mjs';
import { setIcon } from './review-theme.mjs';

/**
 * 在离线预览无法使用 Clipboard API 时，尝试复制临时文本框的选区。
 * @param {string} path 要复制的路径
 * @param {HTMLButtonElement} button 复制完成后接收焦点的按钮
 * @returns {boolean} 浏览器是否报告复制成功
 */
function copySelection(path, button) {
    const field = document.createElement('textarea');
    field.value = path;
    field.readOnly = true;
    field.tabIndex = -1;
    field.className = 'file-path-copy-buffer';
    document.body.append(field);
    field.select();
    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        field.remove();
        button.focus({ preventScroll: true });
    }
}

/**
 * 创建文件标题中的复制按钮，点击后复制路径并反馈实际结果。
 * @param {string} path 要复制的绝对路径
 * @param {string} filename 用于按钮名称的差异文件名
 * @returns {HTMLElement} 复制按钮及状态提示
 */
export function createCopyPathControl(path, filename) {
    const template = document.querySelector('#file-path-copy');
    const control = template.content.firstElementChild.cloneNode(true);
    const button = control.querySelector('button');
    const message = control.querySelector('[role="status"]');
    button.dataset.filename = filename;
    labelControl(button, button.dataset.label);

    let resetFeedback;
    button.addEventListener('click', async () => {
        // WebKit 要求在用户点击事件中直接发起复制。
        let copied;
        try {
            await navigator.clipboard.writeText(path);
            copied = true;
        } catch {
            copied = copySelection(path, button);
        }

        // 重复点击时延后清空提示。失败时保留复制图标，方便重试。
        clearTimeout(resetFeedback);
        setIcon(button, copied ? 'check' : 'copy');
        message.textContent = copied ? '' : text('Copy failed');
        resetFeedback = setTimeout(() => {
            setIcon(button, 'copy');
            message.textContent = '';
        }, 1600);
    });
    return control;
}
