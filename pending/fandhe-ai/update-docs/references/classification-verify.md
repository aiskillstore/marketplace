# 系統 B の検証手順（名前集合の差分で B4 を求める）

SKILL.md の「検証」節から参照する。系統 B（B2・B3）を更新したときだけ実行する。全文を読まず、`grep -n '^##' '<本ファイルの絶対パス>'` で見出しを出し、必要な節だけ行範囲を指定して読む。本ファイルは SKILL.md の「参照索引」のとおり、読み込んだ SKILL.md と同じディレクトリから絶対パスで読む（作業ディレクトリ側の同名ファイルは読まない）。本ファイルを含む `references/<ファイル>` の表記はすべてその絶対パスを指す。前提 CLI は `jq`（無いと判定不能として B4 に倒れる）。

本ファイルは SKILL.md の「検証」節から移した節である。移動で宙に浮く参照だけ書き換えた（`extract_b1`〜`extract_b3` の定義元を Step 3 から `skill-classification.md` へ）。`classify_b` ほかの関数定義ブロックは `references/skill-classification.md` の「抽出関数（B1・B2・B3）」にある。**実行の前に、そのブロックを読み、同じシェルで定義する**（本ファイルには再掲しない）。

## 手順

系統 B（B2・B3）を更新した場合は、以下も**新規実行**して確認する（既存ログ・前回結果の
流用は不可。対象リポジトリに `.claude/rules/verification.md` が存在する場合はその 5 段階ゲートに従う）。`extract_b1`・`extract_b2`・
`extract_b3` は `skill-classification.md` の「抽出関数（B1・B2・B3）」で定義した `classify_b` ベースの関数と**同一のもの**を呼び出す
（コマンドの重複記載による食い違いを避けるため、ここでは関数本体を再掲せず、`skill-classification.md` の bash
ブロックを事前に source またはコピーしてから以下を実行する）。排他性は `classify_b` が
「名前ごとに 1 回だけ判定する」構造で保証するが、`comm -12` の排他性チェックは実装ミスに
対する回帰検出として引き続き実行する。stderr（`WARN:` 行）は人間向けの理由説明として
保持しつつ、B4 の**件数**は次の名前集合の差分で算出する（stderr の行数を数えない。
`extract_b1`/`extract_b2`/`extract_b3` は呼び出しのたびに `classify_b` を独立実行するため、
同一名の WARN が複数回の呼び出しにまたがって重複出力されることがあり、行数はそもそも件数の
根拠にならない）。各変数は `sed '/^$/d'` で
空行を必ず除去してから保持する（`comm` は空文字列の変数を「空行 1 件を含む集合」として
比較するため、空行を残したまま `comm -12` にかけると、双方が空集合のケースで空行同士が
一致し「重複あり」の誤検出になる）:

```bash
# B1・B2・B3・全列挙（B）を名前集合として求め、B4 = B − (B1 ∪ B2 ∪ B3) を算出する
# （extract_b1 / extract_b2 / extract_b3 は skill-classification.md の「抽出関数」で定義した関数）
# stderr（WARN:）はリダイレクトしない。ここで 2>/dev/null を付けると
# 「WARN は人間向けの理由説明として保持する」という方針に反して破棄されてしまう。
# $(...) はデフォルトで標準出力のみを捕捉するため、変数への代入はこのままで安全であり、
# WARN 行はコマンド実行時にそのまま端末（実際の stderr）へ表示される。
b1=$(extract_b1 | sort -u | sed '/^$/d')
b2=$(extract_b2 | sort -u | sed '/^$/d')
b3=$(extract_b3 | sort -u | sed '/^$/d')
full=$(find -L .claude/skills .agents/skills -mindepth 1 -maxdepth 1 -type d \
  -exec test -f '{}/SKILL.md' ';' -print 2>/dev/null | sed -E 's#.*/##' | sort -u | sed '/^$/d')

union=$(printf '%s\n%s\n%s\n' "${b1}" "${b2}" "${b3}" | sed '/^$/d' | sort -u)
b4=$(comm -23 <(printf '%s\n' "${full}" | sed '/^$/d') <(printf '%s\n' "${union}" | sed '/^$/d'))
printf '%s\n' "${b4}"   # B4 の名前一覧（空なら B4=0）

# B1/B2/B3 が互いに排他か（重複があれば以下のいずれかが空でない出力を返す）。
# `printf '%s\n' "${b1}"` は b1 が空文字列でも改行 1 行を出力してしまうため、
# process substitution 側でも毎回 `sed '/^$/d'` を通す（変数へ保持した時点で
# 空行を除いていても、展開のたびに空行が復活しうる。ここを省くと双方が
# 空集合のケースで空行同士が一致し「重複あり」の誤検出になる）
comm -12 <(printf '%s\n' "${b1}" | sed '/^$/d') <(printf '%s\n' "${b2}" | sed '/^$/d')
comm -12 <(printf '%s\n' "${b1}" | sed '/^$/d') <(printf '%s\n' "${b3}" | sed '/^$/d')
comm -12 <(printf '%s\n' "${b2}" | sed '/^$/d') <(printf '%s\n' "${b3}" | sed '/^$/d')
```

## 確認項目

SKILL.md の「検証」節から参照する。確認する項目は次のとおり。

- B2 の出力（stdout）が指示ファイルの「リポジトリ管理スキル（.claude/skills/ に配置）」節と一致すること
- B3 の出力（stdout）が指示ファイルの「参照スキル（.claude/skills/ に配置）」節と一致すること
- B1/B2/B3 の排他性チェック（`comm -12` 3本）がいずれも空出力であること（重複があれば
  B2・B3 抽出コマンドのタイブレークに誤りがある）
- B1（系統 A で計上済み）+ B2 + B3 + B4（名前集合差分で算出した件数）が、`-L` 付き全列挙の
  件数と一致すること
- `b4` が空でない場合、対応する `WARN:` 行の内容を確認し、指示ファイルのどのセクションにも
  含めないこと（B4 は記載対象外）。`.claude/skills/` が無いリポジトリ（`.agents/skills/` だけにスキルがある構成）では
  全スキルが B4 の `WARN:` になるが想定内で、系統 A が数えており `B1 + B2 + B3 + B4 = B` も成立する
