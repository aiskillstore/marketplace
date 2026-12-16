---
name: create-issue
description: GitHub Issue を親子構造 (sub-issues) で作成する。`gh issue create` で親・子 Issue を生成し、`gh api .../sub_issues` で親子関係を紐付ける。タイトルは Conventional Commits 形式 (`feat:`, `fix:` 等) を推奨。「Issue 作って」「タスクを分解して Issue 化」などで使用。
model: sonnet
user-invocable: true
---

# create-issue

GitHub Issue を親子構造で作成します。

## 前提条件

- `gh` CLI がインストールされ、認証済みであること
- `gh auth status` で確認できる

## 書き込みの間隔

GitHub のコンテンツ作成の二次制限（毎分 80 件・毎時 500 件。Web・REST・GraphQL の合計）に当たらないよう、書き込み（`gh issue create`・`gh issue edit`・`gh api --method POST`）は 1 件ずつ直列に実行し、各書き込みの直前に `sleep "${WRITE_INTERVAL_SEC:-1}"`（1 秒以上）を置く。`&` や `xargs -P` で並列にしない。`WRITE_INTERVAL_SEC` は 0〜60 の整数だけを許し（`0` は待たないのでテスト専用）、各コードブロックの先頭で検証する。

二次制限の応答（HTTP 403・429 でメッセージに `secondary rate limit` を含む）を受けたら、そこで止める。作成済みの issue 番号を控え、`retry-after` があればその秒数、無ければ 60 秒以上待つ。結果が分からない書き込みは `gh issue list` や `gh issue view` で実物を確かめてから、未完了の分だけを再開する（二重に作らない）。毎時 500 件を超える量は時間を分ける。

## フロー

### Step 1: タスク内容を分析する

ユーザーの説明から以下を抽出:
- 機能・修正の概要
- 背景・モチベーション
- 受け入れ条件
- 個別タスクへの分解

### Step 1.5: milestone を決定する

作成する Issue（親・子とも同一）に GitHub Milestone を割り当てるかユーザーに確認する。
ユーザーに確認し、明示的な返答を待つ。「Issue を作って」等、このスキルを起動する依頼そのものは、この確認の承認にならない。起動時の指示にこの確認を省くことの明示（例: 「確認なしで起票してよい」）が含まれている場合に限り、確認を省いて続行してよい。承認が無く対話もできない環境では、書き込みをせず確認事項を報告して止める。（起動時の指示に milestone の指定または不要の明示があれば、それを承認とみなす。）

**milestone 非運用リポジトリのガード**: リポジトリに milestone が 1 件も存在しない場合
（closed 含む）は milestone 非運用リポジトリとみなし、確認せずこのステップをスキップする
（ユーザーが明示的に milestone 割当を求めた場合を除く）。

```bash
MILESTONE_COUNT=$(gh api "repos/{owner}/{repo}/milestones?state=all" --jq 'length')
# MILESTONE_COUNT が 0 なら、このステップをスキップして Step 2 へ進む
```

- 割り当てる場合:
  - 親 Issue 番号が分かっている場合（既存ツリーへの追加等）は、
    `gh issue view <親番号> --json milestone --jq '.milestone // empty | "\(.number)\t\(.title)"'` で
    親の milestone の番号と名前を取得し、継承してよいかユーザーに確認する。取得結果が空（親が milestone 未設定）の場合は
    継承せず、次の一覧提示フローへ進む
  - 親が不明・親の milestone が空の場合は
    `gh api repos/{owner}/{repo}/milestones --jq '.[] | select(.state=="open") | "\(.number)\t\(.title)"'`
    でオープン中の milestone 一覧（番号と名前）を提示し、選んでもらう
  - 一覧にない新規 milestone 名を使う場合は、`gh issue create --milestone` が既存名しか
    受け付けないため、先に `gh api --method POST "repos/{owner}/{repo}/milestones" --jq .number -f "title=<名前>"`
    で作成し（この POST の直前にも `sleep` を置く）、応答の番号を使う。名前はコマンド文字列へ連結せず 1 つの引数としてだけ渡し、
    `'` `"` `$` バッククォート `\` を含む名前はユーザーに別名を依頼する（同名の closed milestone があると 422 になるため reopen か別名をユーザーに確認する）
  - 決定した milestone の番号（数字のみ）を控える。名前はコマンドへ書き込まない。
    コードブロックはそれぞれ別のシェルで実行され変数は引き継がれないため、下の各コードブロックの
    先頭で `MILESTONE_NUMBER=` に控えた番号を置き、名前は API から取得する
  - 親 Issue 番号が分かっていて親が milestone 未設定の場合は、親にも反映する
    （子だけ milestone が付き親が未設定のまま残る不整合を防ぐ。冪等）:

    ```bash
    MILESTONE_NUMBER=   # Step 1.5 で控えた番号（割り当てないなら空のまま）
    MILESTONE=""
    case "${MILESTONE_NUMBER}" in
      '') ;;
      *[!0-9]*) echo "milestone 番号が数字ではない。中止する" >&2; exit 1 ;;
      *) MILESTONE=$(gh api "repos/{owner}/{repo}/milestones/${MILESTONE_NUMBER}" --jq .title) \
           && [[ -n "${MILESTONE}" ]] \
           || { echo "milestone の取得に失敗。中止する" >&2; exit 1; } ;;
    esac
    if [[ -n "${MILESTONE}" ]]; then
      # 書き込みどうしの間隔（秒）。0〜60 の整数だけを許す（既定 1。0 は待たないのでテスト専用）
      case "${WRITE_INTERVAL_SEC:-1}" in [0-9]|[0-5][0-9]|60) ;; *) echo "WRITE_INTERVAL_SEC は 0〜60 の整数にする" >&2; exit 1 ;; esac
      sleep "${WRITE_INTERVAL_SEC:-1}"
      gh issue edit <親番号> --milestone "${MILESTONE}"
    fi
    ```

- 割り当てない場合: Step 2・3 の `MILESTONE_NUMBER` は空のまま進む（Issue は milestone なしで作成する）

### Step 2: 親 Issue を作成する

```bash
MILESTONE_NUMBER=   # Step 1.5 で控えた番号（割り当てないなら空のまま）
MILESTONE=""
case "${MILESTONE_NUMBER}" in
  '') ;;
  *[!0-9]*) echo "milestone 番号が数字ではない。中止する" >&2; exit 1 ;;
  *) MILESTONE=$(gh api "repos/{owner}/{repo}/milestones/${MILESTONE_NUMBER}" --jq .title) \
       && [[ -n "${MILESTONE}" ]] \
       || { echo "milestone の取得に失敗。中止する" >&2; exit 1; } ;;
esac
PARENT_ARGS=(--title "feat: 機能名")
if [[ -n "${MILESTONE}" ]]; then
  PARENT_ARGS+=(--milestone "${MILESTONE}")
fi

# 書き込みどうしの間隔（秒）。0〜60 の整数だけを許す（既定 1。0 は待たないのでテスト専用）
case "${WRITE_INTERVAL_SEC:-1}" in [0-9]|[0-5][0-9]|60) ;; *) echo "WRITE_INTERVAL_SEC は 0〜60 の整数にする" >&2; exit 1 ;; esac
sleep "${WRITE_INTERVAL_SEC:-1}"
gh issue create "${PARENT_ARGS[@]}" \
  --body "$(cat <<'EOF'
## 概要
...

## 背景
...

## 受け入れ条件
- [ ] 条件1
- [ ] 条件2

## 関連
- Figma: ...
- 関連 Issue: #...
EOF
)"
```

タイトルは Conventional Commits 形式: `feat:`, `fix:`, `chore:` 等。

### Step 3: 子 Issue を作成する

各個別タスクを子 Issue として 1 件ずつ直列に作成する（子が複数あっても並列にしない）。`MILESTONE_NUMBER` は親と同じ番号を、このコードブロックの先頭にも置く:

```bash
MILESTONE_NUMBER=   # Step 1.5 で控えた番号（割り当てないなら空のまま）
MILESTONE=""
case "${MILESTONE_NUMBER}" in
  '') ;;
  *[!0-9]*) echo "milestone 番号が数字ではない。中止する" >&2; exit 1 ;;
  *) MILESTONE=$(gh api "repos/{owner}/{repo}/milestones/${MILESTONE_NUMBER}" --jq .title) \
       && [[ -n "${MILESTONE}" ]] \
       || { echo "milestone の取得に失敗。中止する" >&2; exit 1; } ;;
esac
CHILD_ARGS=(--title "feat: タスク名")
if [[ -n "${MILESTONE}" ]]; then
  CHILD_ARGS+=(--milestone "${MILESTONE}")
fi

# 書き込みどうしの間隔（秒）。0〜60 の整数だけを許す（既定 1。0 は待たないのでテスト専用）
case "${WRITE_INTERVAL_SEC:-1}" in [0-9]|[0-5][0-9]|60) ;; *) echo "WRITE_INTERVAL_SEC は 0〜60 の整数にする" >&2; exit 1 ;; esac
# 子ごとに（題名と本文を差し替えて）繰り返す。各作成の直前に待つ
sleep "${WRITE_INTERVAL_SEC:-1}"
gh issue create "${CHILD_ARGS[@]}" --body "..."
```

### Step 4: Sub-issues として紐付ける

`gh api` を使用して子 Issue を親の sub-issues に追加する。GitHub sub-issues API は **issue 番号ではなく database id** を要求するため、先に `gh api` で database id を取得してから渡す:

```bash
# 書き込みどうしの間隔（秒）。0〜60 の整数だけを許す（既定 1。0 は待たないのでテスト専用）
case "${WRITE_INTERVAL_SEC:-1}" in [0-9]|[0-5][0-9]|60) ;; *) echo "WRITE_INTERVAL_SEC は 0〜60 の整数にする" >&2; exit 1 ;; esac
# 子 Issue の database id を取得する（issue 番号 {child_number} から変換）
child_id=$(gh api "repos/{owner}/{repo}/issues/{child_number}" --jq '.id')

# database id を sub_issue_id に渡して紐付ける。子が複数あれば 1 件ずつ直列に、各 POST の直前に待つ
sleep "${WRITE_INTERVAL_SEC:-1}"
gh api \
  --method POST \
  "repos/{owner}/{repo}/issues/{parent_number}/sub_issues" \
  -F "sub_issue_id=${child_id}"
```

### Step 5: Issue URL を返す

作成した親 Issue と子 Issue の URL を一覧表示する。

## 検証

Issue 作成後、以下で確認する。

```bash
# 親 Issue の内容と sub-issues の紐付けを確認
gh issue view <親Issue番号>

# sub-issues が正しく紐付いているか確認
gh api "repos/{owner}/{repo}/issues/<親Issue番号>/sub_issues" --jq '.[].number'
```

- 親 Issue に全子 Issue が列挙されていること
- 各 Issue のタイトルが Conventional Commits 形式になっていること

## よくある失敗

| 問題 | 回避策 |
|------|--------|
| `sub_issue_id` に issue 番号を渡す | `gh api .../issues/<number>` の `.id`（database id）を取得して渡す |
| 子 Issue が独立して完了できない粒度になっている | 受け入れ条件を見直し、単一の関心事に絞って再分解する |
| 認証エラーで `gh api` が失敗する | `gh auth status` で認証状態を確認し、`gh auth login` で再認証する |

## 注意事項

- Issue タイトルは Conventional Commits 形式を推奨
- 子 Issue は独立して完了できる粒度にする
- 書き込みは直列にし、各書き込みの直前に 1 秒以上空ける（「書き込みの間隔」節）。二次制限に当たったら止めて待ち、実物を確かめて未完了の分だけ再開する
- milestone の要否は Step 1.5 の扱いに従って確認する（milestone が 1 件も存在しないリポジトリは Step 1.5 のガードによりスキップする）。ラベルが必要な場合も別途確認する（確認の扱いは Step 1.5 と同じ）

## sandbox 環境での実行

このスキルはネットワーク越しの GitHub 操作（`gh issue create` / `gh api .../sub_issues`）を必須とする。該当コマンドはコマンド単位で sandbox 無効にして実行する。ネットワーク遮断を解除できない環境では実行できない。`.git`・`.agents`・`.codex` へ書く手順は無い。`codex exec` では昇格要求が出ないため、ネットワークを使えずコマンドを実行できなかったときは、書き込みをせず、できなかった旨を報告して止める。
