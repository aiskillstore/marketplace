# 構造ツリーの詳細を docs へ移したリポジトリの更新（Step 3・Step 5 の詳細）

SKILL.md の Step 3「Repository Structure の更新」と Step 5 から参照する。更新対象が `CLAUDE.md`（Step 0 の結果が `claude`）のときだけ使う。`AGENTS.md`（`agents`）のときは使わず、従来どおり Step 0 の書き込み規則に従う。本ファイルは SKILL.md の「参照索引」のとおり、読み込んだ SKILL.md と同じディレクトリから絶対パスで読む（作業ディレクトリ側の同名ファイルは読まない）。本ファイル中の「Step N」は SKILL.md の節を指す。

context の予算のため、`CLAUDE.md` の構造ツリーを docs へ原文のまま移し、`CLAUDE.md` には管理区間（`.claude/`・`.agents/skills/` 等）とトップレベルの 1 行要約だけを残すリポジトリがある。移動先は次のどちらかである。

| 形 | 移動先 |
|----|--------|
| 1 ファイル（`details`） | `docs/repo-structure-details.md` |
| 分割（`split`） | `docs/repo-structure/<dir>.md`（トップレベルのディレクトリごと。`<dir>` はディレクトリ名そのもの） |

このようなリポジトリで詳細の行を `CLAUDE.md` へ書き戻さないため、Step 3 の構造ツリーの更新の前に、書く先をこのスキルの `scripts/tree-dest.sh` で決める。

## 書く先の判定（Step 3 の構造ツリーの更新の前に実行する）

フェンスの `SKILL_DIR` は Step 0 と同じ取得元・検証で埋める。取得元を識別できない場合、または確認に通らない場合は、このフェンスを実行せず、構造ツリーを更新せずに止めて報告する。`BASE_HASH` には Step 1 の `BASE_COMMIT` の値を単一引用符の中に入れる（空なら空のまま）。フェンスはリポジトリのルートで実行する。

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
SCRIPT="${SKILL_DIR}/scripts/tree-dest.sh"
if [[ ! -f "${SCRIPT}" || ! -r "${SCRIPT}" ]]; then
  echo "エラー: ${SCRIPT} が無い、または読めない。停止する" >&2; exit 1
fi
# 最終行が UPDATE_DOCS_TREE_DEST <claude|details|split|error-...>。非ゼロ終了はそのまま終了ステータスにする
BASE_HASH='<Step 1 の BASE_COMMIT の値>'
if [[ -z "${BASE_HASH}" ]]; then
  bash "${SCRIPT}" --root .
elif [[ "${BASE_HASH}" =~ ^[0-9a-f]{40}$ ]]; then
  bash "${SCRIPT}" --root . --base "${BASE_HASH}"
else
  echo "エラー: BASE_COMMIT が 40 桁の小文字 16 進ではないため中止する" >&2; exit 1
fi
```

出力の行は次のとおり（エラーのときは最終行だけ）。

| 行 | 意味 |
|----|------|
| `UPDATE_DOCS_TREE_FILE <パス>` | 詳細を書く既存のファイル（ルート相対）。`details` は 1 行、`split` は `docs/repo-structure/` の `*.md` を名前順に全部 |
| `UPDATE_DOCS_TREE_MAP <dir> <書く先>` | `BASE_COMMIT` があるときだけ。変更のあったトップレベルのディレクトリごとの書く先（移動は移動元と移動先の両方）。書く先は `CLAUDE.md`・ファイルのパス・`skip`・`ask` のどれか。1 つのディレクトリに 2 行出ることがある |
| `UPDATE_DOCS_CLAUDE_BYTES <n>` | `CLAUDE.md` のバイト数（`wc -c` と同じ数え方） |
| `UPDATE_DOCS_TREE_DEST <語彙>` | 最終行。下の表 |

`docs/repo-structure/` と `docs/repo-structure-details.md` の両方があるときは `split` になり、stderr に「両方がある。`docs/repo-structure/` を優先」の警告が出る。このとき `docs/repo-structure-details.md` は書き換えない。

## 結果の扱い

| 最終行 | 詳細の行を書く先 | `CLAUDE.md` で更新するもの |
|--------|----------------|--------------------------|
| `claude` | `CLAUDE.md`（移動先が無い。従来どおり） | 構造ツリー全体（SKILL.md Step 3 のとおり） |
| `details` | `docs/repo-structure-details.md` | 管理区間とトップレベルの 1 行要約だけ |
| `split` | `UPDATE_DOCS_TREE_MAP` が示す `docs/repo-structure/<dir>.md` だけ | 管理区間とトップレベルの 1 行要約だけ |
| `error-usage`（終了コード 1） | なし | 引数の誤り。書かずに報告して止める |
| `error-root`・`error-no-claude`（終了コード 2） | なし | ルートか `CLAUDE.md` が無い。書かずに報告して止める |
| `error-symlink`・`error-name`（終了コード 3） | なし | 書く先の実体がリポジトリの外・壊れたリンク・改行を含む名前・`CLAUDE.md` と `AGENTS.md` が同じファイル・`docs/repo-structure` がリポジトリ内のディレクトリへ辿れないリンク（壊れたリンク・ファイルへのリンク）・docs 側のファイルが `AGENTS.md` か `CLAUDE.md` と同じファイル（symlink・ハードリンク）。書かずに報告して止める。構成の修正はユーザーに任せる |
| `error-git`・`error-list`（終了コード 4） | なし | 外部コマンドの失敗。`error-git` は `BASE_COMMIT..HEAD` の差分を取れない、`error-list` は `docs/repo-structure/` の列挙（`find`・`sort -z`）・変更のあったディレクトリの整列（`sort`）・一時ディレクトリの作成（`mktemp`）が失敗した（空の一覧のまま成功にしない）。書かずに報告して止める |

## `details`・`split` のときの更新の仕方

- `CLAUDE.md` の構造ツリーで更新するのは、管理区間（`.claude/`・`.agents/skills/`・`.codex/`・`.opencode/` の部分）と、トップレベルのディレクトリの 1 行要約だけ。それ以外の詳細の行（各スキルのスクリプト・テストの説明など）は `CLAUDE.md` へ書き戻さない。1 行要約は 1〜2 行に収める。
- 詳細の行は docs 側のファイルを直接編集して更新する。変えるのはツリー（コードフェンス）の該当行だけで、見出し・説明文・他のディレクトリの行は変えない。
- `UPDATE_DOCS_TREE_MAP` の書く先ごとの扱い:
  - `CLAUDE.md`: 管理区間のディレクトリ。`CLAUDE.md` の該当部分を更新する。同じディレクトリにファイルの行も出ていれば、そのファイルにも同じ変更を反映する。`details` で `docs/repo-structure-details.md` に同じディレクトリの原本の節があるときも、同じ変更を反映する。
  - ファイルのパス: そのファイルだけを更新する。`split` では、行に出ていないファイルは変えない。
  - `skip`: `split` で、対応する `docs/repo-structure/<dir>.md` が無く、`BASE_COMMIT` の時点で既にあったトップレベルのディレクトリ（`docs/`・`.github/` など、詳細を持たないもの）。どこにも書かず、報告に名前だけを挙げる。
  - `ask`: `split` で、対応する `docs/repo-structure/<dir>.md` が無く、`BASE_COMMIT` の後に新しくできたトップレベルのディレクトリ。新しいファイルを作らず、`CLAUDE.md` にも書かない（1 行要約も足さない）。ディレクトリ名を報告に挙げ、ファイルを新設するか既存のどのファイルへ書くかを人に判断してもらう。
- stderr に「名前に英数字と . _ - 以外を含むトップレベルのディレクトリの変更」の警告が出たときは、その変更の書く先を決めずに、`ask` と同じく人に判断してもらう。
- 初回（`BASE_COMMIT` が空）は `UPDATE_DOCS_TREE_MAP` が出ない。`UPDATE_DOCS_TREE_FILE` の各ファイルの詳細ツリーを現在の構成と突き合わせて更新する。`split` で、どのファイルにも行が無いトップレベルのディレクトリは `ask` と同じに扱う。

## `CLAUDE.md` のサイズの確認（Step 3 の更新の後に実行する）

Step 3 の更新を終えたら、上の「書く先の判定」のフェンスをもう一度実行し、`UPDATE_DOCS_CLAUDE_BYTES` を読む。結果が `claude`（移動先が無い）のときも行う。

- 20,000 バイト以下: そのまま Step 4 へ進む。
- 20,000 バイトを超えた: stderr に警告が出る。止めずに Step 4 へ進む（書いた内容は戻さない）。Step 5 の報告に、バイト数と超過分を書き、超えた分の詳細を `docs/repo-structure-details.md` か `docs/repo-structure/<dir>.md` へ移すことを勧める。移すかどうかは人が決め、update-docs 自身は移さない。

## 報告に含めること（Step 5）

- 最終行の語彙と、詳細を書いたファイル（`CLAUDE.md` だけか、docs 側のどのファイルか）
- 両方があったときは、`docs/repo-structure/` を優先し `docs/repo-structure-details.md` を書き換えなかったこと
- `ask` のディレクトリ名と人に判断してほしいこと、`skip` のディレクトリ名
- `UPDATE_DOCS_CLAUDE_BYTES` の値と、20,000 バイトを超えたときの警告・docs への移動の勧め
