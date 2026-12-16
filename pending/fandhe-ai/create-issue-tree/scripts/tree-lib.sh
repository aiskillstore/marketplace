#!/usr/bin/env bash
# tree-lib.sh — イシューツリーの実ツリー取得と表セル無害化の共通ヘルパー（source 専用）
#
# 呼び出し元: create-root-body.sh（Step 6 新規作成経路）と merge-root-body.sh（Step 6 --root 経路）、
#           human-blockers.sh（Step 7 の人手 issue の数え方。tree_prefetch・list_subs・CELL を使う）、
#           list-decision-issues.sh（Step 1。tree_prefetch・list_subs を使う）、create-phase-issues.sh（Step 5。list_subs だけを使う）。
# 写し: update-issue-tree の scripts/ に同じ内容の写しがある（そちらの human-blockers.sh が読む）。このファイルを変えたら、
#       human-blockers.sh の冒頭コメントの「写し」の cp で写し直す（一致は上流の dev/update-issue-tree/tests/human-queue.test.mjs が確かめる）。
# 役割: sub_issues API のページング取得・open 子孫の再帰集計・issue タイトルの表セル無害化・
#       プレースホルダー検査の正規表現を 1 箇所に定義し、2 つのスクリプトで本文生成ロジックを
#       重複させない（Issue #555・#556）。読み取り専用の呼び出し側は、list_subs の前に tree_prefetch を
#       親シェルで 1 回呼ぶと、GraphQL の入れ子の subIssues で数階層をまとめて読んで結果を使い回せる。
# 前提: gh（認証済み）と jq が PATH にあること。リポジトリは gh の {owner}/{repo} 解決に従う（list_subs にホストと
#       owner/repo を渡した場合だけ、そのリポジトリを明示して読む）。
# 契約: 失敗は非ゼロ return。source 元のシェル状態を壊さないため set -e / set -u / trap / exit
#       は置かない（エラー処理は呼び出し側が行う）。二重 source は無害（ガードで即 return）。
#
# このファイルは単体実行しない。

# CELL / TREE_PLACEHOLDER_RE は source 元が参照する（このファイル内では未使用）。GraphQL と jq の定数は $ を展開しない
# shellcheck disable=SC2034,SC2016
# 先読みのキャッシュ（ノード番号 → list_subs と同じ形の配列）。環境から持ち込まれた値を使わないよう、最初の読み込みで
# ガードより前に初期化する。TREE_LIB_CACHE_SCOPE は、どのリポジトリの値かを表す（L=gh の {owner}/{repo}、
# H|host|owner/repo=明示指定）。list_subs は呼ばれ方のスコープが一致するときだけ使う
if [[ -z "${TREE_LIB_LOADED:-}" ]]; then
  TREE_LIB_CACHE='{}'
  TREE_LIB_CACHE_SCOPE=''
fi

[[ -n "${TREE_LIB_LOADED:-}" ]] && return 0
TREE_LIB_LOADED=1

# 指定 issue の sub-issues 全件（JSON 配列）をページングで取得する。失敗時は非ゼロ。
# 使い方: list_subs <n> [<host> <owner/repo>]。ホストと owner/repo（呼び出し側で形式を検証した値）を渡すと、
# gh の {owner}/{repo} の解決に頼らずそのリポジトリを明示して読み、repository_url の owner/repo が渡した owner/repo と
# 一致する（大小を区別しない）要素だけを返す（sub-issue は別リポジトリの issue でもよく、番号はリポジトリごとなので、
# 別リポジトリの要素を同じ番号の対象リポジトリの issue と取り違えない）。除くのは別リポジトリと確かめられた要素だけ、
# つまり repository_url が API の URL の形式（https?://<host>[:<port>]/repos/<owner>/<repo>。GHES は /api/v3/repos/…。
# 大小を区別しない。文字列全体で照合し、改行や余分なパスを含むものは形式違い）で owner/repo が違う要素だけである。
# repository_url が無い・文字列でない・形式が違う要素が 1 つでもあれば取得の失敗として非ゼロを返す（識別できない要素を
# 落とすと、対象リポジトリの子とその下を数え漏らしたまま成功になる）。
# 渡さなければ従来どおり {owner}/{repo} で読み、全要素を返す。ページの終わりは絞り込む前の件数で判定する。
# どちらの経路でも、1 ページの応答は単一の JSON 配列でなければならない（配列の後ろに別の値が続く・空・null・配列でない応答は
# 取得の失敗として非ゼロ）。確かめずに件数を取ると jq 'length' が複数行や 0 行を返して整数の比較が失敗し、ページングが
# 終わらないか、最初の値だけの不完全な集計で成功する
list_subs() {
  local n="$1" host="${2:-}" slug="${3:-}" page=1 res count all='[]' more=1 hit want=L
  # 先読み済みで、スコープが一致するノードならその値を返す。無ければ REST で読む
  [[ -n "${host}" ]] && want="H|${host}|${slug}"
  if [[ -n "${TREE_LIB_CACHE_SCOPE}" && "${TREE_LIB_CACHE_SCOPE}" == "${want}" ]] \
    && hit=$(printf '%s' "${TREE_LIB_CACHE}" | jq -ce --arg k "${n}" '.[$k] // empty' 2>/dev/null) && [[ -n "${hit}" ]]; then
    printf '%s' "${hit}"
    return 0
  fi
  # 呼び出し元が export した関数で差し替えられる組み込み（true・[・break）は、ループの条件・判定・脱出に使わない。
  # [[ ]]・for・while は構文なので関数で上書きできない。ページの終わりは break ではなく more で抜ける
  while [[ "${more}" -eq 1 ]]; do
    if [[ -n "${host}" ]]; then
      res=$(gh api --hostname "${host}" "repos/${slug}/issues/${n}/sub_issues?per_page=100&page=${page}") || return 1
    else
      res=$(gh api "repos/{owner}/{repo}/issues/${n}/sub_issues?per_page=100&page=${page}") || return 1
    fi
    # 応答には本文が含まれ、引数に載せると ARG_MAX / MAX_ARG_STRLEN を超え得るため、以降も printf（組み込み）経由の
    # stdin で jq へ渡す
    count=$(printf '%s' "${res}" | jq -s 'if length == 1 and (.[0] | type) == "array" then .[0] | length
      else error("sub_issues の応答が単一の JSON 配列でない") end') || return 1
    case "${count}" in '' | *[!0-9]*) return 1 ;; esac
    if [[ -n "${host}" ]]; then
      # 形式は固定の正規表現で確かめ、owner/repo は文字列で比べる（slug を正規表現へ埋め込まない。リポジトリ名は . を含み得る）。
      # \A と \z は文字列全体の端（^ と $ は行の端にも一致するので、改行を挟んだ値を通してしまう）
      all=$({ printf '%s' "${all}"; printf '%s' "${res}"; } | jq -s --arg slug "${slug}" '.[0] + (.[1]
        | map(if (.repository_url | type) == "string"
                and (.repository_url | test("\\Ahttps?://[A-Za-z0-9.-]+(:[0-9]{1,5})?/(api/v3/)?repos/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+\\z"; "i"))
              then . else error("repository_url が無い・文字列でない・形式が違う要素") end
          | select(.repository_url | ascii_downcase | split("/") | .[-2:] | join("/") == ($slug | ascii_downcase))))') || return 1
    else
      all=$({ printf '%s' "${all}"; printf '%s' "${res}"; } | jq -s '.[0] + .[1]') || return 1
    fi
    if [[ "${count}" -lt 100 ]]; then
      more=0
    else
      page=$((page + 1))
    fi
  done
  printf '%s' "${all}"
}

# --- GraphQL による先読み（tree_prefetch） ---
# 1 回の問い合わせで起点の直下から 3 階層分の subIssues（と最下段の件数）を読む。段ごとの件数は f1/f2/f3 の変数で渡す。
# 実測（#1063 のツリー）: f1/f2/f3 = 10/30/10・各段 labels(first:20) で rateLimit.cost = 36・nodeCount = 69,510（stateReason はスカラーでコストは変わらない）
# （上限 500,000。REST とは別枠の GraphQL 5000 ポイント/時間を使う。コストは件数ではなく件数の上限で決まる）。
# subIssues(first:100) の 3 段入れ子は 100 万ノードで拒否されるため、段を絞って足りない分は追加の取得で読む
_TREE_GQL_QUERY='query($owner:String!,$name:String!,$n:Int!,$after:String,$f1:Int!,$f2:Int!,$f3:Int!){
repository(owner:$owner,name:$name){nameWithOwner url issue(number:$n){
subIssues(first:$f1,after:$after){pageInfo{hasNextPage endCursor}nodes{
number state stateReason title databaseId repository{nameWithOwner url} labels(first:20){pageInfo{hasNextPage}nodes{name}}
subIssues(first:$f2){pageInfo{hasNextPage}nodes{
number state stateReason title databaseId repository{nameWithOwner url} labels(first:20){pageInfo{hasNextPage}nodes{name}}
subIssues(first:$f3){pageInfo{hasNextPage}nodes{
number state stateReason title databaseId repository{nameWithOwner url} labels(first:20){pageInfo{hasNextPage}nodes{name}}
subIssuesSummary{total}}}}}}}}}}'

# 応答 1 ページを検証して正規化する。入力は gh の stdout、--arg slug は絞り込み先（空なら全要素）。
# 出力: {top:{elems,hasNext,cursor}, entries:{番号:配列}, todo:[番号]}。entries は直下の子を最後まで読めたノードだけ
# （最下段は件数 0 のものだけ）。読み切れなかった・形が崩れたノードは entries に入れず、list_subs の REST が読む。
# 起点の直下に崩れた要素があれば、応答全体を失敗にする
_TREE_GQL_JQ='def lc: ascii_downcase;
def okrepo: (.repository | type) == "object" and (.repository.nameWithOwner | type) == "string"
  and (.repository.nameWithOwner | test("^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$"))
  and (.repository.url | type) == "string" and (.repository.url | test("^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?/"));
def labok: (.labels | type) == "object" and .labels.pageInfo.hasNextPage == false and (.labels.nodes | type) == "array"
  and all(.labels.nodes[]; type == "object" and (.name | type) == "string");
def eok: type == "object" and (.number | type) == "number" and .number >= 1 and .number == (.number | floor)
  and (.state == "OPEN" or .state == "CLOSED") and has("stateReason") and ((.stateReason | type) == "string" or .stateReason == null)
  and (.title | type) == "string" and okrepo and labok;
def cok: type == "object" and (.pageInfo.hasNextPage | type) == "boolean" and (.nodes | type) == "array"
  and all(.nodes[]; type == "object");
def full: cok and .pageInfo.hasNextPage == false and all(.nodes[]; eok);
def more: cok and .pageInfo.hasNextPage == true and all(.nodes[]; eok);
def nrm: .repository.nameWithOwner as $x
  | (.repository.url | capture("^https?://(?<h>[^/]+)").h) as $h
  | {number, state: (.state | lc), state_reason: (if .stateReason == null then null else (.stateReason | lc) end), title, labels: [.labels.nodes[] | {name}],
      repository_url: (if $h == "github.com" then "https://api.github.com/repos/" + $x else "https://" + $h + "/api/v3/repos/" + $x end),
      id: .databaseId};
if has("errors") then error("errors") else . end
| .data.repository as $r
| if ($r | type) != "object" or ($r.nameWithOwner | type) != "string" or ($r.issue | type) != "object" then error("shape") else . end
| (if $slug != "" then ($slug | lc) else ($r.nameWithOwner | lc) end) as $target
| def same: (.repository.nameWithOwner | lc) == $target;
  def keep: if $slug != "" then select(same) else . end;
  def grp: {key: .number, conn: .subIssues};
  $r.issue.subIssues as $g0
| if ($g0 | cok) and all($g0.nodes[]; eok) then . else error("g0") end
| [ $g0.nodes[] | select(same) | . as $e1 | ($e1 | grp),
    ( $e1.subIssues as $c1 | select($c1 | full) | $c1.nodes[] | select(same) | . as $e2 | ($e2 | grp),
      ( $e2.subIssues as $c2 | select($c2 | full) | $c2.nodes[] | select(same) | {key: .number, leaf: .subIssuesSummary.total} ) ) ] as $gs
| {top: {elems: [$g0.nodes[] | keep | nrm], hasNext: $g0.pageInfo.hasNextPage, cursor: $g0.pageInfo.endCursor},
    entries: ([$gs[] | select(.conn | full) | {key: (.key | tostring), value: [.conn.nodes[] | keep | nrm]}]
              + [$gs[] | select(.leaf == 0) | {key: (.key | tostring), value: []}] | from_entries),
    todo: ([$gs[] | select(.conn | more) | .key] + [$gs[] | select((.leaf | type) == "number" and .leaf > 0) | .key] | unique)}'

# 1 ページ分の GraphQL 呼び出し。使い方: _tree_gql_page <n> <host> <owner/repo> <after>。host が空なら gh の {owner}/{repo}
_tree_gql_page() {
  local n="$1" host="$2" slug="$3" after="$4"
  if [[ -n "${host}" ]]; then
    if [[ -n "${after}" ]]; then
      gh api --hostname "${host}" graphql -f query="${_TREE_GQL_QUERY}" -f owner="${slug%%/*}" -f name="${slug#*/}" \
        -F n="${n}" -F f1=10 -F f2=30 -F f3=10 -f after="${after}" 2>/dev/null
    else
      gh api --hostname "${host}" graphql -f query="${_TREE_GQL_QUERY}" -f owner="${slug%%/*}" -f name="${slug#*/}" \
        -F n="${n}" -F f1=10 -F f2=30 -F f3=10 2>/dev/null
    fi
  elif [[ -n "${after}" ]]; then
    gh api graphql -f query="${_TREE_GQL_QUERY}" -F owner='{owner}' -F name='{repo}' \
      -F n="${n}" -F f1=10 -F f2=30 -F f3=10 -f after="${after}" 2>/dev/null
  else
    gh api graphql -f query="${_TREE_GQL_QUERY}" -F owner='{owner}' -F name='{repo}' \
      -F n="${n}" -F f1=10 -F f2=30 -F f3=10 2>/dev/null
  fi
}

# 起点 issue の下を GraphQL で先読みし、list_subs が使うキャッシュを作る。読み取り専用の経路で、親シェルから呼ぶ
# （$(...) の中で呼ぶとキャッシュが戻り時に消える）。使い方: tree_prefetch <n> [<host> <owner/repo>]。
# 引数の形式が不正・GraphQL の失敗・応答の形の崩れ・カーソルの異常のときはキャッシュを捨てて警告を 1 行出し、REST 経路のまま
# 進める（常に 0 を返す。REST が正本で、それ自体が失敗で止まる）。GraphQL の呼び出しは 1 回の先読みで 20 回まで。超えたら
# 読み切れた分だけを残す。書き込みの経路（紐付け後の読み直しを確かめる側）では呼ばない
tree_prefetch() {
  local n="${1:-}" host="${2:-}" slug="${3:-}" scope=L cache='{}' queue visited=' ' calls=0 ok=1 max=20
  local start after elems more resp out cursor nq
  TREE_LIB_CACHE='{}'
  TREE_LIB_CACHE_SCOPE=''
  [[ "${n}" =~ ^[1-9][0-9]*$ ]] || return 0
  if [[ -n "${host}${slug}" ]]; then
    [[ "${host}" =~ ^[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] && [[ "${slug}" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ ]] || return 0
    scope="H|${host}|${slug}"
  fi
  queue="${n}"
  # ループの条件・脱出に差し替え得る組み込み（true・[・break）を使わない
  while [[ -n "${queue}" && "${ok}" -eq 1 && "${calls}" -lt "${max}" ]]; do
    start="${queue%% *}"
    queue="${queue#"${start}"}"
    queue="${queue# }"
    if [[ "${visited}" != *" ${start} "* ]] && ! printf '%s' "${cache}" | jq -e --arg k "${start}" 'has($k)' >/dev/null 2>&1; then
      visited="${visited}${start} "
      elems='[]'
      after=''
      more=1
      while [[ "${more}" -eq 1 && "${ok}" -eq 1 && "${calls}" -lt "${max}" ]]; do
        calls=$((calls + 1))
        resp=$(_tree_gql_page "${start}" "${host}" "${slug}" "${after}") || ok=0
        if [[ "${ok}" -eq 1 ]]; then
          out=$(printf '%s' "${resp}" | jq -ce --arg slug "${slug}" "${_TREE_GQL_JQ}" 2>/dev/null) || ok=0
        fi
        if [[ "${ok}" -eq 1 ]]; then
          cache=$({ printf '%s\n' "${cache}"; printf '%s' "${out}"; } | jq -sc '.[0] + .[1].entries') || ok=0
          elems=$({ printf '%s\n' "${elems}"; printf '%s' "${out}"; } | jq -sc '.[0] + .[1].top.elems') || ok=0
          nq=$(printf '%s' "${out}" | jq -r '.todo | map(tostring) | join(" ")') || ok=0
          cursor=$(printf '%s' "${out}" | jq -r 'if .top.hasNext then (.top.cursor | if type == "string" and length > 0 then . else "!" end) else "" end') || ok=0
        fi
        if [[ "${ok}" -eq 1 ]]; then
          if [[ -n "${nq}" ]]; then queue="${queue:+${queue} }${nq}"; fi
          if [[ -z "${cursor}" ]]; then
            more=0
          elif [[ "${cursor}" =~ ^[A-Za-z0-9+/=_-]{1,200}$ && "${cursor}" != "${after}" ]]; then
            after="${cursor}"
          else
            ok=0
          fi
        fi
      done
      # 最後まで読めた起点だけを記録する（上限で途切れた部分ページは記録しない）
      if [[ "${ok}" -eq 1 && "${more}" -eq 0 ]]; then
        cache=$({ printf '%s\n' "${cache}"; printf '%s' "${elems}"; } | jq -sc --arg k "${start}" '.[0] + {($k): .[1]}') || ok=0
      fi
    fi
  done
  if [[ "${ok}" -eq 1 ]]; then
    TREE_LIB_CACHE="${cache}"
    TREE_LIB_CACHE_SCOPE="${scope}"
  else
    echo "tree_prefetch: GraphQL での先読みに失敗したため REST で読みます（起点 #${n}）" >&2
  fi
  return 0
}

# 指定 issue の全子孫のうち open な issue 件数を再帰で数えて stdout へ出す。Step 5 は sub-issue への
# 追加分解を許すため、直下だけでなく 3 階層目より深い open issue も総件数に含める。
# 失敗時は非ゼロ。使い方: count_open_desc <n> [<host> <owner/repo> [<depth>]]。host と owner/repo は list_subs へ
# 全階層で引き継ぐ（渡さないと孫以降が {owner}/{repo} の解決先＝別リポジトリの同番号から取得され得る）。
# depth は循環・異常な深さへの安全弁（超過は失敗扱い）
count_open_desc() {
  local n="$1" host="${2:-}" slug="${3:-}" depth="${4:-0}" subs open c cnum
  [[ "${depth}" =~ ^[0-9]+$ ]] && [[ "${depth}" -le 20 ]] || return 1
  subs=$(list_subs "${n}" ${host:+"${host}" "${slug}"}) || return 1
  open=$(printf '%s' "${subs}" | jq '[.[] | select(.state == "open")] | length') || return 1
  for cnum in $(printf '%s' "${subs}" | jq -r '.[].number'); do
    c=$(count_open_desc "${cnum}" "${host}" "${slug}" $((depth + 1))) || return 1
    open=$((open + c))
  done
  printf '%s' "${open}"
}

# issue タイトルは非信頼データ。シェル展開には載せず、本文へ書く前に HTML 文字参照へ変換する。
# 改行（CR/LF）は空白 1 つへ、& < > ` \ | は文字参照へ置換する。& を最初に置換するのは、後続の置換が出す
# 文字参照の & を二重変換しないため。生成行にバッククォート・<!--・-->・バックスラッシュ・HTML タグ・列区切りの | が
# 入らないので、merge-root-body.sh の判定（曖昧な記号での中止・<details> の数え上げ）を乱さず、
# GitHub 上の表示は元のタイトルのまま（文字参照として描画される）
CELL='gsub("[\r\n]+"; " ") | gsub("&"; "&amp;") | gsub("<"; "&lt;") | gsub(">"; "&gt;") | gsub("`"; "&#96;") | gsub("\\\\"; "&#92;") | gsub("\\|"; "&#124;")'

# ルート本文に残ってはならないプレースホルダー（grep -E 用）。Step 3 の雛形・手書き例の取り残しを検出する
TREE_PLACEHOLDER_RE='<phase[0-9]*_number>|\(作成後に更新\)|#N([^0-9A-Za-z]|$)|^\|.*\|[[:space:]]*N[[:space:]]*(\||$)'
