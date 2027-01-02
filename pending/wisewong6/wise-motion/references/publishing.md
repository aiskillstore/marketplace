# 通过 GitHub 自动发布共享组件包

发布流程为 [publish.yml](../.github/workflows/publish.yml)。它只接受当前仓库主分支或版本标签，核对包配置与依赖锁定文件，构建组件、检查字体及公开测试，再把同一份已检查的压缩包上传到版本对应的 GitHub Release。版本标签必须与包版本一致，且提交已进入主分支；预发布版本会被拒绝。

共享组件包只通过 GitHub Release 分发。[npm 上的 wise-motion](https://www.npmjs.com/package/wise-motion) 保留已有版本，不再更新：npm 仓库会拒收超过约 200 MB 的包，当前版本上传时返回 413。流程使用 GitHub 托管的运行机器和仓库自带的临时凭据，不需要 npm 登录或长期发包密钥。

## 安装已发布的版本

在目标工程运行下面的命令，把两处版本替换为实际值：

```sh
npm install --save-exact https://github.com/WiseWong6/wise-motion/releases/download/v<version>/wise-motion-<version>.tgz
```

配套依赖 `react`、`react-dom`、`remotion` 和 `@remotion/cli` 按包内 `package.json` 的固定版本另行安装。技能目录中的 `scripts/install-package.mjs` 和导出的 `install-wise-motion.cjs` 会自动完成这两步，并在当前版本还没有 Release 时降级到同一版本系列最近的已发布稳定版。安装和按需素材下载都需要能访问 GitHub。

## 手动试运行和补发

打开 [GitHub 发布流程](https://github.com/WiseWong6/wise-motion/actions/workflows/publish.yml)，点击 **Run workflow**，选择版本标签或主分支 `main`。默认勾选 `dry_run`，只完成构建、检查和打包，不创建 Release；取消勾选才会真实发布。在主分支试运行时版本标签可能还没推送，所以在版本标签上运行或真实发布时才核对按需素材的下载入口。在版本标签上重跑可以补发中断的上传：Release 里已有的同名文件内容相同时不重复上传，只有上传中断留下的占位文件才会被替换，内容不同的同名文件不会被覆盖。

## 推送版本标签

先更新版本、重建生成文件，并完成本地所需的检查。以下仅为准备版本的命令，实际版本由维护者决定：

```sh
npm version patch --no-git-tag-version
npm run build
npm run test:ci
```

审阅并提交版本变更、推送主分支后，为该提交创建与包版本对应的标签（例如包版本为 `1.2.3` 时使用 `v1.2.3`），再推送这个标签。标签推送会真实发布，不是试运行。流程不自动提高版本；一个版本号只对应一份包，已上传的包不会被覆盖，需要改动时使用新的版本号。包中的按需素材清单依赖同版本 GitHub 标签，真实上传前会逐文件下载并核对摘要，所以标签必须先于 Release 存在。

## 检查范围与失败处理

`npm run test:ci` 包括目录和字体检查、版本与来源核对、安装与发布程序测试、包安装与素材分发测试、检索与源码交付测试，以及组件接入回归。字体检查依赖 Python 的 `fonttools` 和 `brotli`；发布流程会安装与本机验证一致的固定版本。

完整 `npm test` 还要读取本机私有历史档案与原作文件，继续留在本地执行。云端检查不等同于全部历史回归、真实浏览器播放或视频渲染验收。

检查与打包失败不会发布。上传失败后先看流程日志，再在同一标签上重跑流程补发。GitHub 要求 Release 中的每个文件小于 2 GiB。分发保留代码、完整运行字体、常用素材及全部来源许可；制作原件沿用既有排除规则。积木背景的93张无损播放帧保留在 Git 仓库，不进入发布包，在 `ASSET-MANIFEST.json` 标记为 `delivery: github`。素材安装程序按所选动效准备这些帧；固定版本、大小和 SHA-256 都必须匹配，不在播放时请求远端，也不改变图像质量。本地完整源码和已准备工程保持离线可用。
