import { parsePatchFiles } from '@pierre/diffs';

/**
 * 返回补丁中单个文件的差异。调用方提供一个 Git 文件块。
 * @param {string} patch 单个文件的补丁
 * @returns {import('@pierre/diffs').FileDiffMetadata} 文件差异
 */
export function parseFilePatch(patch) {
    const files = parsePatchFiles(patch, { throwOnError: true }).flatMap((entry) => entry.files);
    if (files.length !== 1) {
        throw new Error('Full file context must contain one file diff.');
    }
    return files[0];
}

/**
 * 返回完整和精简补丁共享的标识。保留旧文件名和状态以区分改名与同名项。
 * @param {import('@pierre/diffs').FileDiffMetadata} file 当前文件的差异
 * @returns {string} 文件标识
 */
export function fullFileKey(file) {
    return JSON.stringify([file.type, file.prevName, file.name]);
}

/**
 * 解开已选文件的完整上下文，不读取同报告中的其他文件。
 * @param {string} encoded 以 Base64 保存的 gzip 补丁
 * @returns {Promise<import('@pierre/diffs').FileDiffMetadata>} 含完整上下文的文件差异
 */
export async function loadFullFile(encoded) {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const patch = await new Response(stream).text();
    return parseFilePatch(patch);
}
