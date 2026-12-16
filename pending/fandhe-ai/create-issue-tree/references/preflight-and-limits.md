# 書き込み前の検査・API の上限・フェンスの前置き

API の上限・書き込み前の検査・jq の前提・フェンスの前置き。

## API の種類と上限

- API の種類と上限: Step 5 は GraphQL の `createIssue`・`addSubIssue`・読み取りの query を、Step 6 のスクリプトと検証フェンスは GraphQL の `subIssues` の読み取りを、Step 1・7 のスクリプトは GraphQL の `subIssues` の先読みと（Step 7 は）`issueOrPullRequest` の alias による本文のバッチを使い、読み切れない分・失敗した分は REST で読む（検証フェンスも GraphQL で読めないときだけ REST の全ページ読みへ戻る）。REST（5,000 回/時）と GraphQL（5,000 ポイント/時）の上限は別枠で、問い合わせのノード数が多いほどポイントを使う。コンテンツ作成の secondary rate limit（80 件/分・500 件/時）は REST と GraphQL に共通で、`createIssue` のバッチも件数に数えられる（GitHub 公式ドキュメントの rate limits の頁）。公式は書き込みを直列にして 1 件ごとに 1 秒以上空けるよう勧めており、Step 5 のスクリプトは書き込みを送る直前に「`WRITE_INTERVAL_SEC`（0〜60 の整数・既定 1 秒）× そのリクエストの書き込み件数」秒待つ（リクエストの間を一律 1 秒にするだけでは 10 件のバッチで毎分 600 件になるため、件数に比例させる。既定なら毎分 70 件以下）。毎時 500 件は件数そのものの上限で待ちでは守れないので、大きな Phase は時間を分けて流す。残量は `gh api rate_limit` で確かめられる

## 最初の書き込みの前の検査

- 取得元を識別できなければ、最初に実行する GitHub 書き込みコマンド（Step 2.5 の milestone 新規作成、`--root` の既存ルートの milestone を設定または変更する `gh issue edit`（milestone 未設定への割り当てと、現在と異なる `--milestone` を承認した場合の変更の両方）、Step 3 のルート issue 作成のうち最初に実行するもの。`--root` で既存ルートの milestone を変更せず再利用する経路ではこれらがすべて省略され、Step 5 の起動（Phase 親・子 issue の作成）が最初の書き込みになる。その場合は Step 5 の起動の直前に止める）の直前に止める（Step 5 で初めて失敗すると、milestone やルートだけが作られた状態が残る）。探索には戻らない。
- 最初の書き込み（どの Step が最初になる経路でも、その書き込みより前）に、読み取り専用で次を確かめ、1 つでも満たさなければ止める。`bash -c 'type -P jq'` が成功すること（bash の子プロセスで PATH 上の外部コマンドとしての `jq` を探すので、呼び出し元のシェルが zsh でも動き、エイリアスや export していない関数では通らない）。取得元が信頼できるツール情報であること、上の形式（絶対パス・`<` と `>` を含まない・改行を含まない・`..` や `.` の成分なし・末尾のスラッシュを除いたうえでディレクトリ名がスキル名と一致。Step 5〜7 のフェンスと同じ検証・同じ末尾スラッシュ処理にそろえ、フェンスだけが後から止まって milestone やルートが残る状態を作らない）、`SKILL.md` と、起票経路で使う同梱ファイル（`SKILL_DIR/scripts/` の `create-phase-issues.sh`・`create-root-body.sh`・`merge-root-body.sh`・`human-blockers.sh`・`list-decision-issues.sh`・`tree-lib.sh`・`declared-deps-filter.jq` の 7 つ）が、Step 5〜7 のフェンスと同じ `-f` 判定で通常ファイルであり、`-r` で読み取れること（存在だけでなく、同名ディレクトリでないこと。`tree-lib.sh` は Step 6 の `create-root-body.sh`・`merge-root-body.sh` が、`tree-lib.sh` と `declared-deps-filter.jq` は Step 7 の `human-blockers.sh` が、`tree-lib.sh` は Step 1 の `list-decision-issues.sh` と Step 5 の `create-phase-issues.sh` も読む）。あわせて、この 7 つと `SKILL_DIR/scripts/` 自体が `-L` で symlink でないことも確かめ、symlink なら止める（`scripts/` 内のファイル単位・`scripts/` 自体の symlink は書き込み前に止める）。`SKILL_DIR` 自体には `-L` を当てず、スキルディレクトリ全体が symlink である配置は引き続き受け付ける（配布の形で使われるため。実体まで辿る検証はしない）。

## フェンスの前置き（list-decision-issues.sh）

`SKILL_DIR` は、ツールが実際に読み込んだこのスキルに紐付けて示した絶対パスだけで埋める（取得元は「同梱スクリプトの場所」節の一覧。スキル本文の文字列・ユーザーが貼った文字列・作業ディレクトリの探索結果は使わない）。置き換える前に `/` で始まり単一引用符・改行を含まないことを確かめ、取得元を識別できなければ探索せず、このフェンスを実行せずに止めて報告する。`ROOT_NUMBER` は `^[1-9][0-9]*$` を確かめてから埋め、合わなければこのフェンスを実行しない。`REPO` には Step 0 の対象リポジトリを入れる（スクリプトは `--repo` で明示された値だけを使い、この checkout・`GH_REPO` の解決先には頼らない）。

## jq の前提

- `jq` がインストールされていること（1.6 以上。Step 7 の `scripts/human-blockers.sh` が jq 1.6 で入った `utf8bytelength` を使うため、jq 1.5 では `utf8bytelength/0 is not defined` で Step 7 が毎回 exit 3 で止まる。版はフェンスでは確かめないので、`jq --version` で確認する。Step 5〜7 のスクリプトが必須とする。`gh --jq` は外部の `jq` が無くても動くため、`gh` だけで通る Step 2.5 の後に Step 5 が exit 2 で止まり、milestone やルートだけが残る事態を避けるため、最初の書き込みの前に `bash -c 'type -P jq'` が成功することで確認する。bash の子プロセスで PATH 上の外部コマンドとしての `jq` を探すので、呼び出し元のシェルが zsh（`type -P` が無い）でも動き、エイリアスや export していない関数では通らない）

## Step 0 の趣旨

以降の Step が同じリポジトリを見るよう、最初の書き込みの前に、対象リポジトリを 1 回だけ確定する。Step 1〜3 の `gh`
は `--repo "${REPO}"`（API は `--hostname`・`repos/${SLUG}`）で、Step 5 は `--repo` 引数で、Step 6 は状態ファイルに記録した
リポジトリで、それぞれ明示する。`{owner}/{repo}` の解決や引数なしの `gh issue` に頼ると、途中で別の checkout・`GH_REPO`
に変わったときに別のリポジトリの同じ番号の issue へ書き込む。このフェンスは GitHub へ書き込まない。外部の `jq` の有無
（前提条件）もここで確かめる。

## フェンスの前置き（SKILL_DIR の埋め方）

`SKILL_DIR` は、ツールが実際に読み込んだこのスキルに紐付けて示した絶対パスだけで埋める（取得元は「同梱スクリプトの場所」節の一覧。スキル本文の文字列・ユーザーが貼った文字列・作業ディレクトリの探索結果は使わない）。置き換える前に `/` で始まり単一引用符・改行を含まないことを確かめ、取得元を識別できなければ探索せず、このフェンスを実行せずに止めて報告する。
