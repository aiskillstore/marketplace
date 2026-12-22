# rules の追補手順

update-claude の Step 2-2（Rules 診断）と Step 4-2（不足 Rules を追加する）の詳細。止める条件と承認の境界は SKILL.md の 4-2 にある。

## context-budget.md の追加

context（トークン）の消費を最小にする規約。`paths:` を付けない常時ロードの rule である。

- 診断は存在の有無だけを見る。既にあるファイルは、雛形と中身が違っても旧版とみなさず、差分も提案しない。リポごとに予算の超過の一覧などを足して調整してあるため。
- 無い場合だけ追加を提案し、承認後にこのスキルの `assets/rules/context-budget.md`（SKILL.md と同じディレクトリの下。`init-claude` の同名ファイルを正本とする写しで、内容を一致させる）を `cp` でそのまま写す。対象リポに合わせた書き換え・要約・整形はしない。
- 写した後に `cmp` で一致を確かめる。一致しなければ止めて報告する。
- 対象リポに `dotclaude-via-temp` ルールがあれば `VIA_TEMP='yes'` にする。`_/dotclaude/rules/` に写して `cmp` で確かめた後、`.claude/rules/` へ移す。最終配置先の `.claude/rules/context-budget.md` は、写す前と移す直前の両方で無いことを確かめ、あれば上書きせず止める。

診断（2-2）:

```bash
f='<対象リポジトリの絶対パス>/.claude/rules/context-budget.md'
if [ -e "${f}" ] || [ -L "${f}" ]; then
  echo "あり: 追加しない（中身は比べない）"
else
  echo "無し: 追加を提案する"
fi
```

追加（4-2。承認後だけ実行する）:

```bash
SKILL_DIR='<このスキルの SKILL.md があるディレクトリの絶対パス>'
TARGET='<対象リポジトリの絶対パス>'
VIA_TEMP='<対象リポに dotclaude-via-temp ルールがあれば yes、無ければ no>'
for v in "${SKILL_DIR}" "${TARGET}"; do
  case "${v}" in
    /*) ;;
    *) echo "エラー: 絶対パスでない（${v}）。停止する" >&2; exit 1 ;;
  esac
  case "${v}" in
    *'<'*|*'>'*|*$'\n'*) echo "エラー: 未置換・改行を含むパスがある。停止する" >&2; exit 1 ;;
  esac
done
SRC="${SKILL_DIR%/}/assets/rules/context-budget.md"
FINAL="${TARGET%/}/.claude/rules/context-budget.md"
case "${VIA_TEMP}" in
  yes) DST="${TARGET%/}/_/dotclaude/rules/context-budget.md" ;;
  no) DST="${FINAL}" ;;
  *) echo "エラー: VIA_TEMP は yes か no。停止する" >&2; exit 1 ;;
esac
if [ ! -f "${SRC}" ]; then
  echo "エラー: 雛形 ${SRC} が無い。停止する" >&2; exit 1
fi
for p in "${FINAL}" "${DST}"; do
  if [ -e "${p}" ] || [ -L "${p}" ]; then
    echo "エラー: ${p} が既にある。上書きせず停止する" >&2; exit 1
  fi
done
mkdir -p "$(dirname "${DST}")" || exit 1
cp "${SRC}" "${DST}" || exit 1
cmp "${SRC}" "${DST}" || { echo "エラー: 写しが雛形と一致しない。停止する" >&2; exit 1; }
if [ "${DST}" != "${FINAL}" ]; then
  mkdir -p "$(dirname "${FINAL}")" || exit 1
  if [ -e "${FINAL}" ] || [ -L "${FINAL}" ]; then
    echo "エラー: ${FINAL} が既にある。上書きせず停止する（写しは ${DST} に残る）" >&2; exit 1
  fi
  mv -n "${DST}" "${FINAL}" || exit 1
  cmp "${SRC}" "${FINAL}" || { echo "エラー: 移した後の内容が雛形と一致しない。停止する" >&2; exit 1; }
fi
```

CLAUDE.md に Rules 表があれば、4-5 で次の 1 行を足す（列は対象リポの表に合わせる）。

```markdown
| `context-budget.md` | main / 全 agent | context 予算（常時ロードの予算・書き足すときの原則・読み方・委譲・出力の扱い） |
```

## code-comment-style.md の旧版判定

旧版の判定は、次のどちらかに当たること（「経緯」の語の有無では判定しない。新しい規約にも「書かないこと」側に出る）。

```bash
f=.claude/rules/code-comment-style.md
rc=0; grep -q '長さの目安' "${f}" || rc=$?
case "${rc}" in
  0) ;;
  1) echo "旧版: 長さの目安の節が無い" ;;
  *) echo "判定不能: grep が失敗（exit ${rc}）。旧版でないとは扱わない" ;;
esac
rc=0; grep -nE '積極的に記載|背景・経緯' "${f}" || rc=$?
case "${rc}" in
  0) echo "旧版: 経緯を書く対象にしている（上の行）" ;;
  1) ;;
  *) echo "判定不能: grep が失敗（exit ${rc}）。旧版でないとは扱わない" ;;
esac
```
