---
name: update-docs
description: >
  前回更新コミット (_/.last-update-docs で追跡) からの差分をもとに、指示ファイルのスキル一覧・リポジトリ構造ツリーを更新する。
  更新するのは CLAUDE.md があれば CLAUDE.md、無ければ AGENTS.md の「ある方」のみ（両方あれば CLAUDE.md だけ）。
  新スキル追加時、.claude/agents・.claude/rules・.agents/skills・.codex/agents・.opencode/agents の変更時、
  「ドキュメント更新して」「CLAUDE.md を更新して」「AGENTS.md を更新して」で使用。
model: haiku
user-invocable: true
---

# update-docs

コード変更に基づいて、対象リポジトリの指示ファイル（`CLAUDE.md` または `AGENTS.md` の**ある方**）を更新し、`_/.last-update-docs` に記録します。

更新するのは 1 つだけで、Step 0 で選ぶ。`CLAUDE.md` があれば `CLAUDE.md` だけを更新する（`AGENTS.md` があっても触らない）。`CLAUDE.md` が無く `AGENTS.md` があれば `AGENTS.md` を更新する。どちらも無ければファイルを作らずに報告して止める。以降、選ばれた方を「指示ファイル」と呼ぶ。

## `_/.last-update-docs` ファイル形式

```
commit_hash=<hash>
commit_subject=<1行目>
commit_date=<ISO 8601>
```

このファイルは `.gitignore` で除外されローカル専用。

## 参照索引

詳細は `references/` へ分けてある。読むのは、読み込んだこの SKILL.md と同じディレクトリの `references/` だけで、Step 0 と同じ取得元・検証で確かめた `SKILL_DIR` の値（絶対パス）に `/references/<ファイル>` をつないだ絶対パスで読む。作業ディレクトリ側の `references/`・`skills/`・`.agents/skills/`・`.claude/skills/` は探さず、そこにある同名のファイルは読まない（関数定義や検証コマンドを実行するため、囮のファイルを使わない）。`SKILL_DIR` を確かめられないときは `references/` を読まずに止めて報告する。以降、本文と各 reference の `references/<ファイル>` はすべてこの絶対パスを指す。

全文を読まず、その絶対パスを単一引用符で囲んだ `grep -n '^##' '<絶対パス>'` で見出しを出し、該当節だけを行範囲を指定して読む（ただし系統 B の関数定義ブロックは、実行前に全体を読む）。シェルの状態は呼び出しごとに消えるため、`SKILL_DIR` の変数は引き継がず、値を埋め込んだ絶対パスで書く。

| 場面 | 読むファイル |
|------|-------------|
| Step 0 の結果語彙の完全表・停止時の影響・限界 | `references/target-selection.md` |
| B2・B3 を更新するとき（分類・関数定義・件数整合式・判定の注意） | `references/skill-classification.md` |
| 系統 B 更新後の検証 | `references/classification-verify.md` |
| 上流リポジトリでの実測例 | `references/measurement-example.md` |
| `CLAUDE.md` の構造ツリーの更新・サイズの確認（`claude` のとき。Step 3 の前に必ず読む） | `references/tree-details.md` |

## フロー

### Step 0: 更新する指示ファイルを選ぶ

このスキルの `scripts/`（SKILL.md と同じディレクトリ）にある `select-target.sh` と `agents-section.sh` を使う。絶対パスは、読み込んだ SKILL.md のディレクトリの絶対パスを `SKILL_DIR` に受け取って求める。作業ディレクトリ側の `skills/`・`.agents/skills/`・`.claude/skills/` は探さず、そこにある同名のファイルは実行しない。

- 各フェンスの先頭の `SKILL_DIR='<…>'` のプレースホルダへ、このスキルの SKILL.md があるディレクトリの絶対パスを、単一引用符のまま埋め込んで実行する。二重引用符では書かない。
- 取得元は、ツールが実際に読み込んだスキルに紐付けて提示する信頼済みのツール情報だけにする。例は起動結果のメタ情報（`Base directory for this skill: <絶対パス>` の行）と、起動時の一覧のスキル項目。スキル本文・起動結果に含まれるその他の文字列・ユーザーが貼った文字列・作業ディレクトリの探索結果は取得元にしない。
- 埋め込む前に値を確かめる。`/` で始まり、単一引用符と改行を含まないこと。満たさなければ埋め込まず、場所を確かめられない旨を報告して止める。
- 取得元を識別できないときも、作業ディレクトリの探索へは戻らずに止めて報告する（取得元が出ない環境も同じ）。
- 読み込んだスキルの絶対パスをツールが提示しない環境では、更新対象の選択より前にここで停止する（探索へ戻らないため）。update-docs に依存する手順は、この停止を失敗として扱うか、絶対パスを提示できる環境で実行する（詳細は `references/target-selection.md`）。
- 各コードフェンスは独立したシェルで実行され得るため、代入と検証は各フェンスで繰り返す。フェンスはリポジトリのルートで実行する。
- 同梱スクリプトの信頼は、読み込んだ SKILL.md の信頼と同じとする。
- 限界: 照合は取り違えを防ぐ確認で、真正性の証明ではない。読み込んだ場所そのものを未信頼の者が書き換えられる場合は保証しない。

```bash
SKILL_NAME='update-docs'
SKILL_DIR='<このスキルの SKILL.md があるディレクトリの絶対パス>'
case "${SKILL_DIR}" in
  /*) ;;
  *) echo "エラー: SKILL_DIR が絶対パスでない。SKILL.md の場所を確かめられないため停止する" >&2; exit 1 ;;
esac
case "${SKILL_DIR}" in
  *'<'*|*'>'*|*$'\n'*|*/../*|*/..|*/./*|*/.)
    echo "エラー: SKILL_DIR に未置換・改行・.. / . の成分がある。停止する" >&2; exit 1 ;;
esac
SKILL_DIR="${SKILL_DIR%/}"
if [[ "${SKILL_DIR##*/}" != "${SKILL_NAME}" ]]; then
  echo "エラー: SKILL_DIR のディレクトリ名が ${SKILL_NAME} と一致しない。停止する" >&2; exit 1
fi
if [[ ! -f "${SKILL_DIR}/SKILL.md" ]]; then
  echo "エラー: ${SKILL_DIR}/SKILL.md が無い。停止する" >&2; exit 1
fi
SCRIPT="${SKILL_DIR}/scripts/select-target.sh"
if [[ ! -f "${SCRIPT}" ]]; then
  echo "エラー: ${SCRIPT} が無い。停止する" >&2; exit 1
fi
# 最終行が UPDATE_DOCS_TARGET <claude|agents|none>。非ゼロ終了はそのまま終了ステータスにする
bash "${SCRIPT}" --root .
```

最終行の語彙で次のとおり進む。

| 結果 | 更新する指示ファイル | 以降の扱い |
|------|---------------------|-----------|
| `claude` | `CLAUDE.md` | 直接編集する（リポジトリ内への symlink のときも可）。`AGENTS.md` があっても読み書きしない（バイト単位で変えない） |
| `agents` | `AGENTS.md` | update-docs 専用のマーカー区間の中だけを `agents-section.sh` で書く（次の「`agents` のときの書き込み規則」）。区間の外は変えない。`CLAUDE.md` は直接編集しない。同一ファイルで一方が symlink のときも `agents`（stderr に警告） |
| `none` | なし | ファイルを作らず、どちらも無かったことを報告して止める（Step 1 以降へ進まない） |
| `error-symlink`（終了コード 3） | なし | symlink のリンク先がリポジトリの外・壊れている・通常ファイルでない。書かずに報告して止める。リンクの修正はユーザーに任せる |
| `error-hardlink`（終了コード 3） | なし | 両者が同じファイルへのハードリンク。書かずに報告して止め、どちらかを symlink か別ファイルにするよう案内する |
| 上記以外の非ゼロ終了 | なし | 使い方の誤り・ルート不在。原因を報告して止める |

各行の完全な文面は `references/target-selection.md`。

#### `agents` のときの書き込み規則

`AGENTS.md` には init-codex 系の管理区間や、setup-repo-guards が置くレビュー観点集など、人が育てた本文がある。そのため次を守る。

- **`AGENTS.md` への書き込みは `agents-section.sh` だけで行う。** ファイルの直接編集（エディタ操作・`sed`・リダイレクト等）は禁止する。
- 書くのは `<!-- agent-cli-skills:update-docs:start -->` 〜 `<!-- agent-cli-skills:update-docs:end -->` の中身だけ。区間が無ければ末尾へ追記される。区間の外（管理区間・見出し・観点集）はバイト単位で変わらない。
- 区間に書く内容は、スキル一覧と構成の節（Step 3 の `## Current Skills (N)`・リポジトリ管理スキル・参照スキルの各節と、Repository Structure）。区間の中身を読み、`CLAUDE.md` の場合と同じ更新を施した**全文**を `_/update-docs-section.md` へ書いて（`_/` が無ければ作る）`--block` に渡す。中身に 2 つのマーカー（`update-docs` 用と `agents-md` 用の start / end）の文字列は含めない。
- 区間の外にある同名の節や手書きの記述は更新しない。
- 次のときは書かずに止まるので、結果語彙を報告してユーザーに対応を求める: 自マーカーが片方のみ・重複・逆順（`error-markers`）、`agents-md` 管理区間の内側にある、または内側に含む（`error-nested`）、コードフェンスが閉じていない（`error-fence`）、中身にマーカーがある（`error-block-marker`）、`--block` の中身のファイルがシンボリックリンク（`error-symlink`）、走査のあとに `AGENTS.md` が書き換えられた（`error-changed`。他の更新を上書きしないため。内容を確かめてから再実行する）。自分でマーカーを直したり、スクリプトを迂回したりしない。
- 書き込み後の `AGENTS.md` が 32768 バイト（Codex の既定の読み込み上限）を超えると stderr に警告が出る。書き込みは行われる。報告に警告を含め、一覧の簡素化をユーザーに提案する。

書き込み先は `select-target.sh --print-write-path` が返す物理パスで、`AGENTS.md` がリポジトリ内の別ファイルへの symlink でもリンクは壊さずリンク先の実体へ区間だけを書く。`error-symlink`・`error-hardlink` で止めた場合は、その語彙と終了コードをそのまま報告して止まる。書き込みの手順は Step 3 で区間の中身の全文を `_/update-docs-section.md` へ書いたあとに実行する（ファイルが無いとスクリプトが止まる）。

このフェンスの `SKILL_DIR` も Step 0 と同じ取得元・検証で埋める。取得元を識別できない場合、または確認に通らない場合は、このフェンスを実行せず、書き込まずに止めて報告する。

```bash
SKILL_NAME='update-docs'
SKILL_DIR='<このスキルの SKILL.md があるディレクトリの絶対パス>'
case "${SKILL_DIR}" in
  /*) ;;
  *) echo "エラー: SKILL_DIR が絶対パスでない。SKILL.md の場所を確かめられないため停止する" >&2; exit 1 ;;
esac
case "${SKILL_DIR}" in
  *'<'*|*'>'*|*$'\n'*|*/../*|*/..|*/./*|*/.)
    echo "エラー: SKILL_DIR に未置換・改行・.. / . の成分がある。停止する" >&2; exit 1 ;;
esac
SKILL_DIR="${SKILL_DIR%/}"
if [[ "${SKILL_DIR##*/}" != "${SKILL_NAME}" ]]; then
  echo "エラー: SKILL_DIR のディレクトリ名が ${SKILL_NAME} と一致しない。停止する" >&2; exit 1
fi
if [[ ! -f "${SKILL_DIR}/SKILL.md" ]]; then
  echo "エラー: ${SKILL_DIR}/SKILL.md が無い。停止する" >&2; exit 1
fi
SCRIPT="${SKILL_DIR}/scripts/agents-section.sh"
if [[ ! -f "${SCRIPT}" ]]; then
  echo "エラー: ${SCRIPT} が無い。停止する" >&2; exit 1
fi
AGENTS_SECTION="${SCRIPT}"

# select-target.sh も同じ SKILL_DIR の scripts/ から求め、書き込みより前に存在を確かめる。
SELECT_TARGET="${SKILL_DIR}/scripts/select-target.sh"
if [[ ! -f "${SELECT_TARGET}" ]]; then
  echo "エラー: ${SELECT_TARGET} が無い。停止する" >&2; exit 1
fi

# 書き込み先は select-target.sh が決める。--print-write-path は、選択と同じ検証（リポジトリ内の
# 通常ファイル・symlink を最後まで辿る・ハードリンクは拒否）を通った物理パスだけを返す。
sel_status=0
SEL_OUT="$(bash "${SELECT_TARGET}" --root . --print-write-path)" || sel_status=$?
if (( sel_status != 0 )); then
  printf '%s\n' "${SEL_OUT}"
  echo "exit=${sel_status}" >&2
  exit "${sel_status}"
fi
if [[ "$(printf '%s\n' "${SEL_OUT}" | tail -n 1)" != "UPDATE_DOCS_TARGET agents" ]]; then
  echo "エラー: 更新対象が AGENTS.md ではないため、区間を書かずに止める（Step 0 の結果を確認する）" >&2
  exit 1
fi
TARGET_FILE="$(printf '%s\n' "${SEL_OUT}" | sed -n 's/^UPDATE_DOCS_WRITE_PATH //p')"
if [[ -z "${TARGET_FILE}" ]]; then
  echo "エラー: 書き込み先のパスを得られないため、区間を書かずに止める" >&2
  exit 1
fi

# 書き込み前に --check で結果語彙（appended / replaced / unchanged）を確かめ、
# 非ゼロ終了はそのままフェンスの終了ステータスにする
BODY="_/update-docs-section.md"
status=0
bash "${AGENTS_SECTION}" --target "${TARGET_FILE}" --block "${BODY}" --check || status=$?
if (( status == 0 )); then
  bash "${AGENTS_SECTION}" --target "${TARGET_FILE}" --block "${BODY}" || status=$?
fi
rm -f "${BODY}"
if (( status != 0 )); then
  echo "exit=${status}" >&2
  exit "${status}"
fi
```

最終行は `UPDATE_DOCS_SECTION_RESULT <appended|replaced|unchanged|error-...>`。`unchanged` なら `AGENTS.md`（リンクのときはリンク先の実体）は書き換えられていない。

### Step 1: 前回の更新コミットを確認する

`_/.last-update-docs` を読み込んで `commit_hash` を取得する。値は**展開する前に**検証し、40 桁の小文字 16 進（`^[0-9a-f]{40}$`）でなければ報告して止める（コマンドやオプションとして解釈される値を後続のシェルへ渡さないため）。ファイルが存在しない場合は初回扱いで、`BASE_COMMIT` は空になる。

```bash
LAST_FILE="_/.last-update-docs"
BASE_HASH=""
if [[ -f "${LAST_FILE}" ]]; then
  BASE_HASH="$(sed -n 's/^commit_hash=//p' "${LAST_FILE}" | head -n 1)"
  if [[ ! "${BASE_HASH}" =~ ^[0-9a-f]{40}$ ]]; then
    echo "エラー: ${LAST_FILE} の commit_hash が 40 桁の小文字 16 進ではないため中止する（ファイルを確認する）" >&2
    exit 1
  fi
fi
# 出力の BASE_COMMIT を Step 2 で使う（空なら初回）
echo "BASE_COMMIT=${BASE_HASH}"
```

### Step 2: 変更内容を確認する

Step 1 の `BASE_COMMIT` の値を単一引用符の中に入れて実行する。シェルの状態は呼び出しごとに消えるため、フェンスの中でも形式を検証し直す。初回（空）は直近 10 件のコミットを見て、現在の構成を Step 3 で全件確認する。

```bash
BASE_HASH='<Step 1 の BASE_COMMIT の値>'
if [[ -z "${BASE_HASH}" ]]; then
  git log -n 10 --oneline
elif [[ "${BASE_HASH}" =~ ^[0-9a-f]{40}$ ]]; then
  git log "${BASE_HASH}..HEAD" --oneline
  git diff "${BASE_HASH}..HEAD" --stat
  # 次の場所の変更は、一覧・構造ツリーの更新対象になる
  git diff --name-only "${BASE_HASH}..HEAD" -- \
    skills .claude/agents .claude/rules .claude/skills \
    .agents/skills .codex/agents .opencode/agents
else
  echo "エラー: BASE_COMMIT が 40 桁の小文字 16 進ではないため中止する" >&2
  exit 1
fi
```

変更されたファイルと内容を把握する。

### Step 3: 指示ファイルを更新する

Step 0 で選んだ指示ファイル（`CLAUDE.md` または `AGENTS.md`）を更新する。`AGENTS.md` のときは、ここで作った内容を Step 0 の手順で `agents-section.sh` に渡して書き込む（直接編集しない）。

#### Current Skills の更新

スキルを2系統に分けて列挙し、指示ファイルの `## Current Skills` セクションと「リポジトリ管理スキル」セクションをそれぞれ更新する。

**系統 A: 配布可能スキルの全列挙（カウント対象）**

上流リポジトリ（`skills/` を持つ）では `skills/` を列挙する。`skills/` を持たない消費側
リポジトリでは `.agents/skills/` を列挙する（該当ディレクトリが無い場合も含めて空集合として
扱い、非ゼロ終了で手順を止めない）。

```bash
# -L で symlink を追従する（skills/<name> や .agents/skills/<name> がディレクトリへの
# symlink の場合でも SKILL.md を取りこぼさないため。classify_b の候補集合も -L 付きで
# 全列挙しており、-L 無しだと系統 A と B1 の計上件数が食い違う）。
if [ -d skills ]; then
  find -L skills -mindepth 2 -maxdepth 2 -name SKILL.md | sed -E 's#^skills/##; s#/SKILL.md$##' | sort
elif [ -d .agents/skills ]; then
  find -L .agents/skills -mindepth 2 -maxdepth 2 -name SKILL.md | sed -E 's#^\.agents/skills/##; s#/SKILL.md$##' | sort
fi
# いずれのディレクトリも無ければ何も出力しない（空集合。エラー終了しない）
```

- スキル数のカウントを更新: `## Current Skills (N)`（N は系統 A のみ）
- カンマ区切りのスキル名一覧を更新
- 指示ファイル（`AGENTS.md` のときは update-docs の区間）に `## Current Skills` セクションが存在しない場合は新規作成する

**系統 B: `.claude/skills/` / `.agents/skills/` 配下のスキル（列挙対象。N へ入れるかは内訳による）**

各エントリは、`.claude/skills/<name>` を `cd -P && pwd -P` で物理解決した先が `skills/<name>`・`.agents/skills/<name>` のどちらに一致するかで分類する（symlink の位置では判定しない。親 symlink 型でも同じ結果になる）。

| 区分 | 実体の所在 | N に含めるか | 記載先 |
|------|-----------|------------|--------|
| B1 | 配布スキル（`skills/<name>`。`skills/` が無い消費側レイアウトでは `.agents/skills/<name>`） | 含める（系統 A で計上済み。B1 で N を増減させない） | `## Current Skills (N)` |
| B2 | `.claude/skills/<name>/` の実体で、`skills/`・`.agents/skills/` に該当せず `skills-lock.json` にも掲載されていない | 含めない | 「リポジトリ管理スキル（.claude/skills/ に配置）」 |
| B3 | 上流レイアウト（`skills/` あり）で、`.agents/skills/<name>` へ解決される参照スキル | 含めない | 「参照スキル（.claude/skills/ に配置）」 |
| B4 | 誤配置・判定不能（lock 掲載の実ディレクトリ・解決先の不一致・到達不能・`jq` 不在 等） | 含めない | 記載しない（stderr の `WARN:` のみ。構成は変更せず、手動対応が要る旨を報告する） |

- 区分の判定条件の正本は `references/skill-classification.md` の「系統 B の列挙と 3 分類」の表で、系統 B の区分表（B1〜B4）と食い違うときは reference を正とする。
- B2・B3 を更新するときは、実行前に `references/skill-classification.md`（絶対パスで読む）の「抽出関数（B1・B2・B3）」にある、`resolve` から `extract_b3` までの関数定義ブロック（1 つ目の bash ブロック）を読み、同じシェルで定義してから `extract_b2`（リポジトリ管理スキル）・`extract_b3`（参照スキル）を実行する。標準出力が各節の掲載一覧になる。前提 CLI は `jq`（無いと判定不能として B4 に倒れる）。ブロックを読めない・定義できないときは更新せず、止めて報告する。
- 判定できないケースは B1〜B3 へ入れず B4 に倒す（fail-closed）。分類の第一基準は実体の所在で、`skills-lock.json` は曖昧ケースのタイブレークにだけ使う。
- 指示ファイルの「リポジトリ管理スキル（.claude/skills/ に配置）」「参照スキル（.claude/skills/ に配置）」の各セクションを B2・B3 で更新する。セクションが存在しない場合は新規作成する。

#### Repository Structure の更新

以下の変更があった場合に構造ツリーを更新する:

- `.claude/agents/` にエージェント定義が追加・削除された
- `.claude/rules/` にルールが追加・削除された
- `.claude/skills/` にワークフロースキルが追加・削除された
- `.agents/skills/` にスキルが追加・削除された
- `.codex/agents/` に Codex のエージェント定義が追加・削除された
- `.opencode/agents/` に OpenCode のエージェント定義が追加・削除された

`CLAUDE.md` のときは更新の前に `references/tree-details.md` を必ず読み、そのフェンスの最終行で分ける。

| 結果 | 詳細の行を書く先 | `CLAUDE.md` で更新するもの |
|------|----------------|--------------------------|
| `claude` | `CLAUDE.md`（従来どおり） | 構造ツリー全体 |
| `details` | `docs/repo-structure-details.md` | 管理区間（`.claude/`・`.agents/skills/` 等）とトップレベルの 1 行要約だけ |
| `split`（両方あればこちら） | `UPDATE_DOCS_TREE_MAP` の `docs/repo-structure/<dir>.md` だけ | 同上 |
| `error-*`（非ゼロ終了） | なし | 書かずに報告して止める |

`ask`（ファイルが無い新しいディレクトリ）はファイルを作らず `CLAUDE.md` にも書かず、人に判断を求める。`skip`（ファイルが無い既存のディレクトリ）は書かない。更新後に同じフェンスを再実行し、`CLAUDE.md` が 20,000 バイトを超えたら警告を報告する（止めない）。

#### その他の更新対象

- インストール方法の変更
- 新しいコンベンションの追加
- スキル構造（Skill Anatomy）の変更

### Step 4: `_/.last-update-docs` を更新する

```bash
git log -1 --format="%H"  # commit_hash
git log -1 --format="%s"  # commit_subject
git log -1 --format="%cI" # commit_date (ISO 8601)
```

取得した情報で `_/.last-update-docs` を更新:

```
commit_hash=abc123def456
commit_subject=feat(playwright): Playwright リファレンススキルを追加
commit_date=2026-03-21T10:00:00+09:00
```

### Step 5: 更新内容を報告する

更新したファイルの一覧と変更内容を表示する。`AGENTS.md` を更新したときは `agents-section.sh` の結果語彙（`appended` / `replaced` / `unchanged`）と、サイズ超過の警告があればそれも含める。`CLAUDE.md` のときは `references/tree-details.md` の報告項目も含める。`none` で止めたときは、どちらの指示ファイルも無かったので何も作っていないことを報告する。

## 検証

更新後、以下で完了を確認する。

```bash
# 指示ファイル（Step 0 で選んだ CLAUDE.md または AGENTS.md）のスキル数が実ディレクトリ数と一致しているか確認
TARGET_FILE=CLAUDE.md   # agents を選んだときは AGENTS.md
grep "^## Current Skills" "${TARGET_FILE}"
if [ -d skills ]; then
  find -L skills -mindepth 2 -maxdepth 2 -name SKILL.md | wc -l
elif [ -d .agents/skills ]; then
  find -L .agents/skills -mindepth 2 -maxdepth 2 -name SKILL.md | wc -l
else
  echo 0
fi
```

- `## Current Skills (N)` の N がカウントと一致すること
- スキル名一覧に追加・削除したスキルが反映されていること
- `_/.last-update-docs` が最新コミットの hash で更新されていること
- `CLAUDE.md` のとき、詳細の行が判定した書く先にだけあること

系統 B（B2・B3）を更新した場合は、`references/classification-verify.md`（絶対パスで読む）を読み、その手順を**新規実行**して確認する（関数 `extract_b1`〜`extract_b3` は Step 3 と同じ `references/skill-classification.md` の「抽出関数（B1・B2・B3）」のブロックを先に同じシェルで定義する。前提 CLI は `jq`）。既存ログ・前回結果の流用は不可で、対象リポジトリに `.claude/rules/verification.md` が存在する場合はその 5 段階ゲートに従う。確認する項目は同ファイルの「確認項目」の節。

## 注意事項

- 更新対象は Step 0 で選んだ指示ファイル 1 つだけ（`CLAUDE.md` のときは詳細を移した docs のファイルも）。両方あるときの `AGENTS.md` は読み書きしない（同一ファイルで一方が symlink のときは `AGENTS.md` として区間だけを更新し、ハードリンクのとき・どちらも無いときは書かずに止める）。`AGENTS.md` への書き込みは `agents-section.sh` だけで行い、区間の外を変更しない（原文は `references/target-selection.md`）
- 個別スキルの `SKILL.md` や `references/` は更新対象外
- 自動生成ファイルは更新対象外
- `_/.last-update-docs` が `.gitignore` に追加されているか確認する
- 系統 B の判定の注意（`-L` 無し find を使わない・`github-docs` 等の扱い・実ディレクトリ型リポジトリのタイブレーク・B3 の解決先検証・`.agents/skills/` だけにあるスキル・空出力の扱い）は `references/skill-classification.md` の「注意事項（系統 B の判定）」に従う

## コード内コメント

コード内コメントの追加・補強・整理は update-docs の対象外。`comment-code` スキルと対象リポジトリの規約（`.claude/rules/code-comment-style.md` 等）に従う。

## sandbox 環境での実行

このスキルは sandbox 環境で実行できる。ネットワーク越しの操作は行わず、使うのは `git log` / `git diff` などローカルの git 読み取りとファイル入出力だけである。書き込み先は指示ファイル（`CLAUDE.md` または `AGENTS.md`・ワークスペース内）、docs へ移した構造ツリーの詳細（`docs/repo-structure*`）、`_/.last-update-docs`、`_/update-docs-section.md`（`AGENTS.md` を更新するときだけ・書き込み後に削除する）で、`.git`・`.agents`・`.codex` へは書かない（同梱スクリプトは `SKILL_DIR` から読むだけで、`-g` のユーザー領域などワークスペースの外にあってもよい）（`.agents/skills`・`.codex/agents` は変更の検知のために読むだけ）。`agents-section.sh`・`tree-dest.sh` は作業用の一時ファイルを OS の一時ディレクトリ（`TMPDIR`）に作り、終了時に消す。Codex の既定 sandbox でも、これらの書き込み先はワークスペース内なので昇格は要らない。`_/` に書けない環境では、書けなかったことを報告して止める。
