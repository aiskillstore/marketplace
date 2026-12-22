#!/usr/bin/env bash
# merge-root-body.sh — 既存ルート issue の本文へ、今回起票した Phase の行・セクションだけをマージして更新する
#
# 呼び出し元: skills/create-issue-tree/SKILL.md Step 6（--root 指定の部分起票経路）。
# 役割: 旧 Step 6 は --root 用の約 125 行の bash を SKILL.md に埋め込み、実行時の Claude が転記して
#       実行していた。レビュー修正のたびに SKILL.md が肥大し、ヘルパーも tree-lib.sh と二重化して
#       いたため、マージ処理を本スクリプトへ切り出した（Issue #556。新規作成経路は create-root-body.sh）。
#       先行 Phase の表・自由記述は保持し、今回の Phase 行とセクションだけを実ツリーから生成して差し替える。
#
# 使い方: merge-root-body.sh --root <n> --granularity <Nh> --phase <N> --phase-number <n> [--repo <host/owner/repo>]
#   --repo  対象リポジトリ（任意）。渡すと gh issue view・edit と sub_issues の取得をそのリポジトリへ明示する（Step 5 が状態ファイルに
#           記録したリポジトリ）。省略時は gh の {owner}/{repo} の解決に従う
#         引数が無ければ環境変数 ROOT_NUMBER / GRANULARITY / PHASE / PHASE_NUMBER を使う。
#
# Step 3 雛形との対応（追記位置の契約）:
#   - 表のプレースホルダー行 `| (作成後に更新) |` は、実在の Phase 行が 1 つも無い雛形のままのルートで
#     今回の Phase 行へ置き換える位置として awk が読む。`## 運用` 見出しは Phase セクションの挿入位置。
#     文言を変えるときは Step 3 の雛形とテスト (n) を合わせて直す。
#
# 読み取り: 起点以下の sub-issues は tree_prefetch が GraphQL でまとめて読む（失敗時は list_subs の REST。tree-lib.sh）。
#
# 不変条件:
#   - Phase 行・セクションは実ツリーからのみ生成し、タイトルは非信頼データとして無害化する（CELL）。
#   - 最終本文にプレースホルダーが残る・検査に失敗する場合は gh issue edit を呼ばない（fail-closed）。
#   - セクションは一時ファイル、行は ENVIRON 経由で awk へ渡す（環境変数長上限の回帰防止。SEC= で渡さない）。
#   - コードフェンス内の行は見出し・表行・`## 運用` として扱わない（フェンス内の `# コメント` が置換対象セクションの
#     終端に見えて旧内容が残るのを防ぐ）。閉じ忘れのフェンスは追記位置を判定できないため中止する（Issue #557）。
#   - update-issue-tree の管理マーカー（`<!-- update-issue-tree:phase-plan:begin/end -->`）がある本文では区間の内側だけを
#     置換対象にし、外側は素通しする。マーカーが無くても `<details>` 内（update-issue-tree が退避した旧表など）は対象外。
#     マーカーが 1 組でない・除外後も同名の見出しが複数ある・`<details>` が閉じていない本文は、置換先を決められないため中止する。
#     開閉として数えるのは属性の無い `<details>` と `</details>` だけ。判定範囲の行に `<` があってよいのは `<details>` `</details>`
#     `<summary>` `</summary>`（いずれも属性の無い素の形）の一部である場合だけで、これらを取り除いた後に `<` が残る行
#     （属性付きの details・span 等の別タグ・属性値の中の `</details>`・行をまたぐタグ・`>` を欠く閉じタグ）は exit 9 で中止する。`>` 単独は中止しない。
#     行内・行末の `</details>` も閉じとして数える（1 行に複数あれば全て数える）。ただし除外（素通し）にするのは `<details>` の
#     内側で始まる行・開いたまま終わる行・行頭（空白のみ前置）が素の `<details>` / `</details>` の行だけ。表行・見出しの行頭以外に
#     あるタグ文字列は旧版が書いたタイトルの可能性が高く構造ではないので除外せず、置換と読み飛ばしの対象にする（Issue #689）。
#     表行・見出しが外側で始まり開いたまま終わる場合は構造かタイトルか決められないため中止する（awk 内部では exit 10）。
#     コードスパン・HTML コメント・エスケープの状態は追わない。判定範囲（管理マーカーがあれば区間の内側、無ければ本文全体。
#     コードフェンス内と先頭の granularity マーカー行を除く）の行にバッククォート・`<!--`・`-->`・バックスラッシュのいずれかが
#     あれば、タグが文字か構造か決められないため何も書かず中止する（exit 1・stderr に理由。awk 内部では exit 9）。
#   - 一時ファイルは成否によらず削除する（trap は mktemp より先に登録）。
#   - granularity マーカーは常に GRANULARITY で先頭へ 1 行だけ書き直す。
#
# 終了コード: 0 本文をマージして更新した / 1 入力不正・取得失敗・追記位置なし・検査失敗（本文は未更新）/
#            2 前提不備（gh・jq・tree-lib.sh が使えない。本文は未更新）/
#            それ以外は gh issue edit 自身の終了コード（実状態の確認が必要）。
# 成功時の stdout 最終行: result=merged root=<n> phase=<N>。エラーは stderr へ出す。
#
# set -e は使わない。本文がマーカー 1 行だけのとき grep -v が exit 1 を返すのは正常系であり、
# `[ ... ] && break` 等の -e 非互換パターンも含むため、失敗は `|| die` で明示処理する。単体実行用で source しない。
set -uo pipefail

USAGE='使い方: merge-root-body.sh --root <n> --granularity <Nh> --phase <N> --phase-number <n> [--repo <host/owner/repo>]'

die() {
  local code="$1"
  shift
  echo "エラー: $*" >&2
  exit "${code}"
}

ROOT_NUMBER="${ROOT_NUMBER:-}"
GRANULARITY="${GRANULARITY:-}"
PHASE="${PHASE:-}"
PHASE_NUMBER="${PHASE_NUMBER:-}"
REPO=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --root | --granularity | --phase | --phase-number | --repo)
      [[ $# -ge 2 ]] || die 1 "$1 に値がありません。${USAGE}"
      case "$1" in
        --root) ROOT_NUMBER="$2" ;;
        --granularity) GRANULARITY="$2" ;;
        --phase) PHASE="$2" ;;
        --phase-number) PHASE_NUMBER="$2" ;;
        --repo) REPO="$2" ;;
      esac
      shift 2
      ;;
    *) die 1 "未知の引数: $1。${USAGE}" ;;
  esac
done
[[ "${ROOT_NUMBER}" =~ ^[1-9][0-9]*$ ]] || die 1 "--root（ROOT_NUMBER）は正整数で指定してください。"
[[ "${GRANULARITY}" =~ ^[1-9][0-9]*h$ ]] || die 1 "--granularity（GRANULARITY）は正整数+h 形式（例: 2h）で指定してください。"
# PHASE は awk の正規表現へ入るため、数字以外は API 呼び出し前に拒否する
[[ "${PHASE}" =~ ^[0-9]+$ ]] || die 1 "--phase（PHASE）は数字で指定してください。"
[[ "${PHASE_NUMBER}" =~ ^[1-9][0-9]*$ ]] || die 1 "--phase-number（PHASE_NUMBER）は正整数で指定してください。"
# --repo は gh の引数・API のパスへ入れる前に形式を確かめる。ホスト・owner/repo は list_subs へ、--repo は gh issue view・edit へ渡す
LS_ARGS=()
GH_REPO_ARGS=()
if [[ -n "${REPO}" ]]; then
  [[ "${REPO}" =~ ^[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ ]] || die 1 "--repo は host/owner/repo の形式で指定してください。"
  LS_ARGS=("${REPO%%/*}" "${REPO#*/}")
  GH_REPO_ARGS=(--repo "${REPO}")
fi

# gh・jq の欠落はライブラリ読み込み失敗と区別して前提不備（exit 2）にする
command -v gh >/dev/null 2>&1 || die 2 "gh が見つかりません。"
command -v jq >/dev/null 2>&1 || die 2 "jq が見つかりません。"
# shellcheck source=tree-lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/tree-lib.sh" 2>/dev/null \
  || die 2 "tree-lib.sh を読み込めません。"

# trap を mktemp より先に登録する（mktemp 失敗時も作成済みファイルを削除するため）
SEC_FILE=''
CHK_FILE=''
trap 'rm -f "${SEC_FILE}" "${CHK_FILE}"' EXIT

CURRENT_BODY=$(gh issue view "${ROOT_NUMBER}" ${GH_REPO_ARGS[@]+"${GH_REPO_ARGS[@]}"} --json body --jq '.body') \
  || die 1 "ルート issue #${ROOT_NUMBER} の本文を取得できません。中止します。"

# <!-- granularity: Nh --> マーカーは常に GRANULARITY で先頭へ 1 行だけ書き直す。
# 既存本文に旧マーカー行があれば重複させないため、先に取り除いてから先頭へ再出力する。
# 本文がマーカー 1 行だけだと grep -v は exit 1 を返すが正常系なので失敗扱いにしない（2 以上のみ失敗）
rc=0; CURRENT_BODY=$(printf '%s\n' "${CURRENT_BODY}" | grep -vE '^<!-- granularity: [1-9][0-9]*h -->$') || rc=$?
[ "${rc}" -le 1 ] || die 1 "既存本文の granularity マーカー除去に失敗しました（grep exit ${rc}）。中止します。"
NEW_BODY="$(printf '<!-- granularity: %s -->\n' "${GRANULARITY}"; printf '%s\n' "${CURRENT_BODY}")"

# 今回の Phase 行（PHASE_ROW）と「### Phase N: ...」セクション（PHASE_SECTION）を実ツリーから生成する
PTITLE=$(gh issue view "${PHASE_NUMBER}" ${GH_REPO_ARGS[@]+"${GH_REPO_ARGS[@]}"} --json title --jq ".title | ${CELL}") \
  || die 1 "Phase 親 #${PHASE_NUMBER} を取得できません。中止します。"
# 読み取り専用の経路なので、Phase 親以下を GraphQL でまとめて先読みする（失敗しても REST で読む）
tree_prefetch "${PHASE_NUMBER}" ${LS_ARGS[@]+"${LS_ARGS[@]}"}
ALL_CHILDREN=$(list_subs "${PHASE_NUMBER}" ${LS_ARGS[@]+"${LS_ARGS[@]}"}) \
  || die 1 "Phase 親 #${PHASE_NUMBER} の sub-issues を取得できません。中止します。"
# jq が失敗（API 応答の形が想定外）したまま空値で Phase 行・セクションを作ると、既存本文を誤内容で
# 上書きし得るため、変換ごとに終了コードと値の形を確認して失敗時は本文未更新で中止する（fail-closed）
CHILDREN=$(printf '%s' "${ALL_CHILDREN}" | jq '[.[] | select(.state == "open")]') \
  || die 1 "Phase 親 #${PHASE_NUMBER} の sub-issues の絞り込みに失敗しました。ルート本文は更新しません。"
DIRECT=$(printf '%s' "${CHILDREN}" | jq 'length') \
  || die 1 "Phase 親 #${PHASE_NUMBER} の子 issue 数の集計に失敗しました。ルート本文は更新しません。"
[[ "${DIRECT}" =~ ^[0-9]+$ ]] \
  || die 1 "Phase 親 #${PHASE_NUMBER} の子 issue 数が数値ではありません。ルート本文は更新しません。"
CLOSED_NUMS=$(printf '%s' "${ALL_CHILDREN}" | jq -r '.[] | select(.state != "open") | .number') \
  || die 1 "Phase 親 #${PHASE_NUMBER} の closed の子 issue の番号を取得できません。ルート本文は更新しません。"
TOTAL=${DIRECT}

PHASE_SECTION="### Phase ${PHASE}: ${PTITLE}"$'\n\n'"| Issue | タイトル | 分解 |"$'\n'"|-------|---------|------|"
for j in $(seq 0 $((DIRECT - 1))); do
  [ "${DIRECT}" -ge 1 ] || break
  CNUM=$(printf '%s' "${CHILDREN}" | jq -r --argjson j "${j}" '.[$j].number') \
    || die 1 "子 issue の番号を取得できません。ルート本文は更新しません。"
  [[ "${CNUM}" =~ ^[1-9][0-9]*$ ]] \
    || die 1 "子 issue の番号が正整数ではありません。ルート本文は更新しません。"
  CTITLE=$(printf '%s' "${CHILDREN}" | jq -er --argjson j "${j}" ".[\$j].title | ${CELL}") \
    || die 1 "#${CNUM} のタイトルを取得できません。ルート本文は更新しません。"
  GRAND_OPEN=$(count_open_desc "${CNUM}" ${LS_ARGS[@]+"${LS_ARGS[@]}"}) \
    || die 1 "#${CNUM} の子孫を取得できません。中止します。"
  TOTAL=$((TOTAL + GRAND_OPEN))
  if [ "${GRAND_OPEN}" -ge 1 ]; then DECOMP='sub-issue あり'; else DECOMP='-'; fi
  PHASE_SECTION+=$'\n'"| #${CNUM} | ${CTITLE} | ${DECOMP} |"
done
# closed の子は詳細表に出さないが、その下に残った open issue は総数へ入れる。
# 入れないと、closed の下も数える 2 段目以降（count_open_desc）と 1 段目で数え方が食い違う。
# create-root-body.sh と同じ定義（Phase 親の全子孫のうち open のもの）に揃える
for CNUM in ${CLOSED_NUMS}; do
  [[ "${CNUM}" =~ ^[1-9][0-9]*$ ]] \
    || die 1 "closed の子 issue の番号が正整数ではありません。ルート本文は更新しません。"
  GRAND_OPEN=$(count_open_desc "${CNUM}" ${LS_ARGS[@]+"${LS_ARGS[@]}"}) \
    || die 1 "#${CNUM} の子孫を取得できません。中止します。"
  TOTAL=$((TOTAL + GRAND_OPEN))
done
[[ "${TOTAL}" =~ ^[0-9]+$ ]] \
  || die 1 "Phase 親 #${PHASE_NUMBER} の総 open 件数が数値ではありません。ルート本文は更新しません。"
PHASE_ROW="| Phase ${PHASE} | #${PHASE_NUMBER} ${PTITLE} | ${DIRECT} | ${TOTAL} |"

# Phase N が既存本文にあれば、その行とセクションを置き換える（再利用した Phase 親の件数更新）。
# 無ければ表の最終行（'| Phase N |' 行）の直後へ行を挿入し、セクションは既存 Phase セクションと同じ位置
# （'## 運用' の直前）へ挿入する（'## 運用' が無い本文のみ末尾へ追加する）。
# 実在の Phase 行が 1 つも無い Step 3 雛形のままの本文では、'| (作成後に更新) |' 行の位置へ今回の Phase 行を
# 置き換えて挿入する。このプレースホルダー行は実在行の有無によらず出力しない。
# 追記位置がどちらも無い、または行を出力できなかった場合は awk が exit 3 で中止する（fail-closed）。
# コードフェンス（行頭 0〜3 空白の ``` / ~~~、閉じは同記号で開き以上の長さ）の内側の行は F[] で印を付け、
# 見出し・表行・プレースホルダー・運用見出しの判定から外す。ユーザー編集可能な本文で閉じ忘れフェンスがあると
# 以降が全てフェンス内扱いになり実セクションを消し得るため、閉じていなければ exit 5 で本文未更新のまま中止する。
# 管理マーカー区間と <details> の内側は X[] で対象外にし、マーカーの不整合は exit 6、除外後も置換対象の見出しが複数なら exit 7、<details> の閉じ忘れは exit 8、表行・見出しが開いたまま終わる <details> は exit 10、判定範囲内の曖昧な記号（バッククォート・<!--・-->・バックスラッシュ）と許可していない HTML タグ（<details> / <summary> の素の形以外）は exit 9 で中止する。
# 区間指定 {n,m} や gawk 拡張は mawk・BSD awk 非対応のため使わない。
# セクションは全子 issue の行を含み環境変数・引数の長さ上限を超え得るため、一時ファイル経由で渡す。
# 行（1 行）は ENVIRON で渡し、いずれもシェル構文・awk 構文として再評価させない
SEC_FILE=$(mktemp) && printf '%s\n' "${PHASE_SECTION}" > "${SEC_FILE}" \
  || die 1 "Phase セクションの一時ファイルを作成できません。中止します。"
CHK_FILE=$(mktemp) || die 1 "検査用の一時ファイルを作成できません。中止します。"
rc=0
NEW_BODY=$(printf '%s\n' "${NEW_BODY}" | PH="${PHASE}" ROW="${PHASE_ROW}" SECF="${SEC_FILE}" CHKF="${CHK_FILE}" awk '
  # 開きフェンス行なら 1 を返し、記号 fch と長さ flen を保存する。info 文字列に ` を含む ``` 行は開きではない
  function fence_open(line,    ind, rest, len, info) {
    match(line, /^ */); ind = RLENGTH
    if (ind > 3) return 0
    rest = substr(line, ind + 1)
    if (match(rest, /^`+/)) {
      len = RLENGTH; info = substr(rest, len + 1)
      if (len < 3 || index(info, "`") > 0) return 0
      fch = "`"; flen = len; return 1
    }
    if (match(rest, /^~+/)) {
      if (RLENGTH < 3) return 0
      fch = "~"; flen = RLENGTH; return 1
    }
    return 0
  }
  # 閉じフェンス行なら 1 を返す。同じ記号が開き以上の長さで続き、後ろは空白・タブ・CR のみ
  function fence_close(line,    ind, rest, len) {
    match(line, /^ */); ind = RLENGTH
    if (ind > 3) return 0
    rest = substr(line, ind + 1)
    # 三項演算子に正規表現リテラルを置くと $0 との照合結果（0/1）になるため、文字列で渡す
    if (!match(rest, (fch == "`") ? "^`+" : "^~+")) return 0
    len = RLENGTH
    return (len >= flen && substr(rest, len + 1) ~ /^[ \t\r]*$/)
  }
  # 本文へ 1 行出力する。passthru = 1（素通しの退避部分）でなければ検査用ファイルにも書く
  function emit(text, passthru) {
    print text
    if (!passthru) print text > ENVIRON["CHKF"]
  }
  BEGIN {
    sec = ""; n = 0
    while ((rc = (getline sl < ENVIRON["SECF"])) > 0) { sec = (n++ ? sec "\n" : "") sl }
    if (rc < 0) exit 4
  }
  {
    L[NR] = $0
    if (infence) { F[NR] = 1; if (fence_close($0)) infence = 0 }
    else if (fence_open($0)) { F[NR] = 1; infence = 1 }
  }
  END {
    if (infence) exit 5
    ph = ENVIRON["PH"]; row_re = "^[|] Phase " ph " [|]"; sec_re = "^### Phase " ph ":"
    row_done = 0; sec_done = 0; skip = 0; has_sec = 0
    # 管理マーカー区間（update-issue-tree の phase-plan）と <details> は置換対象から外す（X[] = 1）。
    # マーカーがあれば区間の内側だけが対象で外側は素通し。無ければ <details> の外側が対象。
    # マーカーの個数・順序が不整合なら対象範囲を決められないため exit 6 で中止する
    nb = 0; ne = 0; depth = 0
    for (k = 1; k <= NR; k++) {
      if (F[k]) continue
      if (L[k] ~ /^[ \t]*<!-- update-issue-tree:phase-plan:begin -->[ \t\r]*$/) { nb++; bpos = k }
      else if (L[k] ~ /^[ \t]*<!-- update-issue-tree:phase-plan:end -->[ \t\r]*$/) { ne++; epos = k }
    }
    if (nb > 1 || ne > 1 || nb != ne || (nb == 1 && bpos > epos)) exit 6
    # 判定範囲: 管理マーカーがあれば区間の内側だけ（外側は常に素通しで <details> の判定に関わらない）、無ければ本文全体。
    # 範囲内の行にコードスパン・HTML コメント・エスケープの記号（バッククォート・<!--・-->・バックスラッシュ）があると、
    # <details> の開閉が文字か構造かを状態追跡なしには決められないため、何も書かず exit 9 で中止する（fail-closed）。
    # コードフェンス内の行（F[]）は走査しない。先頭の granularity マーカー行（本スクリプトが付ける 1 行）は記号を含むが対象外。
    # 記号が無ければ状態を追わず、各行の開き・閉じタグを左から全て数える（除外する行の条件は下のループ内に記す）。
    lo = 1; hi = NR
    if (nb == 1) {
      lo = bpos + 1; hi = epos - 1
      for (k = 1; k <= NR; k++) if (k <= bpos || k >= epos) { X[k] = 1; XO[k] = 1 }
    }
    for (k = lo; k <= hi; k++) {
      if (F[k]) { if (depth > 0) X[k] = 1; continue }
      s = L[k]
      if (s ~ /^<!-- granularity: [1-9][0-9]*h -->[ \t\r]*$/) continue
      if (index(s, "`") || index(s, "<!--") || index(s, "-->") || index(s, "\\")) exit 9
      # 許可するタグは <details> </details> <summary> </summary> の属性の無い素の形だけ。これらを取り除いたあとに < が残る行
      # （属性付きの details・span などの別タグ・属性値の中の </details>・行をまたぐタグ・> を欠く閉じタグ）は、
      # 属性値や別タグの中の </details> と構造を区別できないため、何も書かず exit 9 で中止する。> 単独は見ない
      t = s; gsub(/<\/?details>|<\/?summary>/, "", t)
      if (index(t, "<")) exit 9
      before = depth
      while (match(s, /<\/details>|<details>/)) {
        if (substr(s, RSTART, 2) == "</") { if (depth > 0) depth-- }
        else depth++
        s = substr(s, RSTART + RLENGTH)
      }
      # 除外するのは details の構造に当たる行（内側で始まる・開いたまま終わる・行頭が素の開き／閉じタグ）だけ。
      # 表行・見出しの行頭以外にあるタグ文字列は旧版が書いたタイトルの可能性が高く、構造ではないので除外しない（Issue #689）。
      # ただし表行・見出しが外側で始まり開いたまま終わる場合は、構造かタイトルか決められないため exit 10 で中止する
      if (before == 0 && depth > 0 && (L[k] ~ /^[|]/ || L[k] ~ /^#+[ \t]/)) exit 10
      if (before > 0 || depth > 0 || L[k] ~ /^[ \t]*<\/?details>/) X[k] = 1
    }
    # 閉じ忘れの <details> は、以降の行が全て除外されて後ろの見出しが置換対象から外れるため、範囲を判定できず中止する
    if (depth > 0) exit 8
    # 追記位置（最終 Phase 行・プレースホルダー行）と置換対象の見出し数は、対象範囲の行だけから数える
    nsec = 0
    for (k = 1; k <= NR; k++) {
      if (F[k] || X[k]) continue
      if (L[k] ~ /^[|] Phase [0-9]+ [|]/) last = k
      else if (L[k] ~ /^[|] [(]作成後に更新[)] [|][ |]*$/) { T[k] = 1; if (!tmpl) tmpl = k }
      if (L[k] ~ sec_re) { has_sec = 1; nsec++ }
    }
    if (nsec > 1) exit 7
    if (last == 0 && tmpl == 0) exit 3
    for (i = 1; i <= NR; i++) {
      line = L[i]
      # 旧節の除去は次の見出しか区間の外へ出る境界（end マーカー）まで続ける。途中の通常コメント行・表は旧節の一部として落とし、
      # 保護対象の <details>（退避節）だけは落とさず出力する
      if (skip && XO[i]) { skip = 0; emit("", 0) }
      if (skip && X[i]) { emit(line, 1); continue }
      if (F[i] && !X[i]) { if (skip) continue; emit(line, 0); continue }
      if (X[i]) {
        # マーカー区間の末尾で、置換対象の節がまだ無ければ区間の内側（end マーカーの直前）へ新節を入れる
        if (nb == 1 && i == epos && !sec_done && !has_sec) { emit(sec, 0); emit("", 0); sec_done = 1 }
        emit(line, 1); continue
      }
      if (skip) { if (line ~ /^(#|##|###) /) { skip = 0; emit("", 0) } else continue }
      if (i in T) { if (last == 0 && i == tmpl && !row_done) { emit(ENVIRON["ROW"], 0); row_done = 1 }; continue }
      if (line ~ row_re) { if (!row_done) { emit(ENVIRON["ROW"], 0); row_done = 1 }; continue }
      if (line ~ sec_re) { if (!sec_done) { emit(sec, 0); sec_done = 1 }; skip = 1; continue }
      if (line ~ /^## 運用/ && !sec_done && !has_sec) { emit(sec, 0); emit("", 0); sec_done = 1 }
      emit(line, 0)
      if (i == last && !row_done) { emit(ENVIRON["ROW"], 0); row_done = 1 }
    }
    if (!sec_done) { emit("", 0); emit(sec, 0) }
    # 唯一のプレースホルダー行が置換対象セクション内にあると skip 分岐で読み飛ばされ、行を出力しないまま終わる
    if (!row_done) exit 3
  }') || rc=$?
if [ "${rc}" -eq 5 ]; then
  die 1 "ルート本文のコードフェンスが閉じていないため追記位置を判定できません。ルート本文は更新しません。"
elif [ "${rc}" -eq 6 ]; then
  die 1 "update-issue-tree の管理マーカー（phase-plan:begin / end）が 1 組になっていないため、置換対象の範囲を判定できません。ルート本文は更新しません。"
elif [ "${rc}" -eq 7 ]; then
  die 1 "置換対象の '### Phase ${PHASE}:' 見出しが管理マーカー・<details> を除いても複数あり、どれを置換するか判定できません。ルート本文は更新しません。"
elif [ "${rc}" -eq 8 ]; then
  die 1 "ルート本文の <details> が閉じていないため置換対象の範囲を判定できません。ルート本文は更新しません。"
elif [ "${rc}" -eq 9 ]; then
  die 1 "ルート本文の <details> を判定する範囲に、バッククォート・<!--・-->・バックスラッシュのいずれかを含む行、または許可していない HTML タグ（<details> / <summary> の素の形以外。属性付きの <details>・<span> 等・> を欠く </details など）を含む行があり、<details> の開閉を判定できません。該当記号を取り除くか、update-issue-tree の管理マーカー区間の外へ移してください。旧形式のエスケープ（タイトル中の | や \\ を \\| ・\\\\ と書いた旧版の生成行）の可能性もあります。その場合は該当行を手で文字参照（&#124; ・&#92; ・&#96;）へ置き換えてください。update-issue-tree が書いた管理マーカー区間内の行も対象です。管理マーカー区間内の旧形式の行は、現行版の update-issue-tree を再実行すると文字参照へ書き直されます。区間の外・手書きの行は手で置き換えてください。ルート本文は更新しません。"
elif [ "${rc}" -eq 10 ]; then
  die 1 "ルート本文の表行または見出し行に、閉じていない素の <details> があり、構造かタイトルの文字列か判定できません。文字参照へ変換する前の旧版が書いたタイトルの可能性があります。該当する <details> を手で &lt;details&gt; に置き換えてください。管理マーカー区間内の行なら、現行版の update-issue-tree を再実行すると書き直されます。ルート本文は更新しません。"
elif [ "${rc}" -ne 0 ]; then
  die 1 "本文の Phase 別表に追記位置（'| Phase N |' 行または '| (作成後に更新) |' 行）がないか、Phase 行を出力できませんでした。中止します。"
fi

# 検査は追記を全て終えた最終本文のうち、今回生成・置換した範囲（awk が CHK_FILE へ書いた、素通しの退避部分
# = 管理マーカー区間の外と <details> 内を除く行）に対し、gh issue edit の直前で行う（fail-closed）。
# 退避された Step 3 表のプレースホルダーは update-issue-tree が保持するため、検査対象にすると移行済みルートが更新できない。
# 追記前に検査すると、追記部分に残ったプレースホルダーが検査を素通りする。
# grep の終了コードは 0=ヒット / 1=なし / 2 以上=失敗。2 以上は「残りなし」へ倒さず中止する
rc=0; grep -qE "${TREE_PLACEHOLDER_RE}" "${CHK_FILE}" || rc=$?
[ "${rc}" -eq 1 ] \
  || die 1 "本文にプレースホルダーが残っている、または検査に失敗した（grep exit ${rc}）。ルート本文は更新しません。"

# 検査を通った NEW_BODY を、検査直後に（本文を変更せず）そのまま gh issue edit へ渡す。
# 本文は stdin 経由で渡し、一時ファイルを作らない。失敗時は gh issue edit 自身の終了コードを伝播する
printf '%s\n' "${NEW_BODY}" | gh issue edit "${ROOT_NUMBER}" ${GH_REPO_ARGS[@]+"${GH_REPO_ARGS[@]}"} --body-file - || exit $?
echo "result=merged root=${ROOT_NUMBER} phase=${PHASE}"
