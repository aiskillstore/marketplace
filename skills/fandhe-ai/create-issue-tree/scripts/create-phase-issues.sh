#!/usr/bin/env bash
# create-phase-issues.sh — 1 つの Phase の Phase 親・子 issue・sub-issue を spec（JSON）から起票し、下から順に紐付ける
# （起票は GraphQL の createIssue を alias で並べたバッチ。REST の issue 作成へは切り替えない）
#
# 呼び出し元: skills/create-issue-tree/SKILL.md Step 5（入力の spec は Step 4 でエージェントがファイル作成で書く）。
# 紐付けは GraphQL の addSubIssue を 1 リクエストに 1 組ずつ spec の順に送る。node id は番号から GraphQL で引く（database id の取得は不要）。
# 役割: 題名・本文を JSON から読み、シェルで再評価せず（`$(...)` や heredoc の終端を踏ませず）、jq が組み立てた GraphQL の
#       variables（一時ファイル）で渡す。依存は複数書け、番号やフラグはスクリプト内で完結する。
#
# 使い方: create-phase-issues.sh --root <n> --phase <N> --spec <spec.json> --state <状態ファイル>
#                                [--phase-number <n>] [--milestone <名前>]
#                                [--repo <host/owner/repo>]
#   --root          ルート issue 番号（正整数）
#   --phase         Phase 番号 N（正整数・先頭 0 なし。phase:N ラベル・feat(phase-N): 題名に使う。01 と 1 を別の Phase に
#                   しないため先頭 0 は拒否する）
#   --spec          spec のパス（下記）。開始時に 1 回だけ読み、以降は複製を使う
#   --state         状態ファイルのパス（無ければ作る。シンボリックリンクは不可）。途中で止まったら同じ spec と同じ
#                   状態ファイルで再実行する。実行中は隣に <状態ファイル>.lock（ディレクトリ）を作り、同じ状態ファイルでの
#                   並行実行を拒否する
#   --phase-number  再利用する Phase 親の番号（任意）。ルート直下の open な issue でなければ拒否する。省略時は
#                   ルート直下の open で、題名が feat(phase-N): で始まり phase:N ラベルを持つ最初の issue を再利用する
#   --milestone     付ける milestone 名（任意）。spec の milestone と両方あって値が違えば拒否する。
#                   SKILL.md はシェルへ自由文字列を埋め込まないため spec の milestone を使う
#   --repo          SKILL.md Step 0 で確定した対象リポジトリ（任意。host/owner/repo）。この checkout・GH_REPO の解決先
#                   （gh repo view）と大小を区別せず比べ、違えば書き込み前に拒否する（Step 1〜7 で別のリポジトリへ書かない）
#
# spec（JSON。未知のキーは拒否）:
#   {"milestone": "<名前・任意>",
#    "phase": {"title": "feat(phase-N): …", "body": "…"},      … Phase 親を新設するときだけ使う
#    "children": [{"title", "body", "owner", "depends_on": [要素のパス], "depends_on_issues": [既存 issue 番号],
#                  "subs": [{"title", "body", "owner", "depends_on": [要素のパス], "depends_on_issues": […]}]}]}
#   owner は "" / "owner:human" のどちらか（省略は ""）。sub を持つ child の owner は "" でなければ拒否する
#   （Issue #904。子を持つ issue に owner ラベルを付けず、sub の owner は sub ごとの値だけを使う。親から複写しない）。
#   "owner:joint" は新規に発行しないので、ほかの不正な値と同じく gh を呼ぶ前に拒否する（Issue #905。人とエージェントの
#   作業が混ざるタスクは準備 → 人の作業 → 反映の 3 段に分ける。既存ツリーに残る owner:joint は、implement-issue-tree の
#   skipLabels で待たせる側の扱いで、このスクリプトは関わらない）。
#   depends_on は spec 内の要素を状態ファイルと同じパス（children[i] は "c<i>"、children[i].subs[j] は "c<i>.s<j>"）で
#   指す。指せるのは作成順（下記）で自分より先に作られる要素だけで、sub から自分の親 child（祖先）は指せない。別の親の
#   sub・先行する child・同じ親の先行する sub をどれも同じ書き方で指す。spec の外の issue は depends_on_issues に番号で書く。
#   配列のキーは、省略だけを空配列とみなす（null・false 等は配列ではないとして拒否する）。
#   implement-issue-tree は親の依存を子へ継承しないため、先行する要素（人手の作業等）に依存する sub は、sub 自身の
#   depends_on に書く。
#
# 起票マーカー: 新設した Phase 親・child・sub の本文の 1 行目に
#   <!-- create-issue-tree:node root=<R> phase=<N> key=<phase|cI|cI.sJ> -->
# と空行 1 行を置く（再利用した既存の Phase 親には付けない）。起票が途中で止まるとルートから辿れない issue が残り、
# update-issue-tree の孤児の再配置が Phase へ紐付けると、sub が揃わない child が実装候補になる。update-issue-tree は
# このマーカーのある孤児を既定で紐付けない（reassign-sub-issue.sh の exit 12）。行には #N・依存の語・タスク ID 形を
# 入れない。既知の限界: 状態ファイルに記録しないまま再実行して残った重複にも付く（紐付けないだけで害は無い）。
#
# 書き込みの間隔: 書き込み（ラベル作成・milestone 設定・createIssue と addSubIssue のバッチ）を送る直前に、環境変数
#   WRITE_INTERVAL_SEC（0〜60 の整数・既定 1）× そのリクエストの書き込み件数の秒だけ待つ（GitHub の二次制限への配慮。
#   バッチも作成 1 件ずつ数えられる前提）。0 は待たない（テスト専用）。不正な値は gh を呼ぶ前に exit 1。
#   書き込みの無い経路（既に作成・紐付け済みの再実行）では待たない。毎時 500 件の上限は待ちでは守れない。
# 処理順: 引数 → gh・jq → spec の全件検証（owner の値を含む）→ ロック → 状態ファイルの照合（番号の重複を含む）→
#         対象リポジトリの確定（最初の gh 呼び出し）と状態ファイルのリポジトリとの照合 → 読み取り（ルート・ルート直下・
#         Phase 親の探索と再確認・状態ファイルの番号の実物との照合・milestone の実在・depends_on_issues の参照先）→
#         状態ファイルのヘッダ・ラベルの確保（最初の書き込み）→ 起票と紐付け。spec か状態ファイルが 1 つでも不正なら gh を 1 回も呼ばずに止め、読み取りで
#         分かる不備（下の終了コード 1）では書き込まずに止める。
#         前回の送信中の要素の照合: <状態ファイル>.inflight があれば、読み取りの段の最初（ルートの確認より前）に、状態ファイルに
#         無い要素が作られているかを実物で照合して記録する（下の「応答の喪失と rate limit」）。
#         起票: リポジトリとラベル・最新の issue 番号の node id を 1 回読み、未作成の要素を作成順（phase → c0 → c0.s0 → … → c1 → …）に、依存の参照先が
#         同じバッチにある・10 件に達するたびに区切って、1 リクエストの mutation（alias i<添字>）で作る。応答は alias ごとに記録する。
#         紐付け: 全件を作ってから、番号 → node id と親の sub-issues を GraphQL で 25 件ずつまとめて読み、3 段を下から順に送る。
#         段 A: sub → child、段 B: child → Phase 親、段 C: Phase 親 → ルート（新設した Phase 親が子の無いまま実装候補に
#         ならないように）。各段は spec の順に 1 組ずつ 1 リクエストで送り、段をまたいで混ぜない。
#         紐付け済みの組は送らず、確認できない組が出たら後続の組も次の段も送らずに exit 3 で止まる（紐付く組は常に
#         spec の順の先頭からの並びで、再実行は失敗した組から続ける）。親の sub-issues が spec の順の先頭からの並びでない
#         （人の手で崩れた等）ときは、自動の並べ替え（reprioritizeSubIssue）は使わず、親の番号と並びを出して exit 3 で止める
#         （外してから再実行する）。紐付けは状態ファイルに記録しない（再実行は親の sub-issues の読み取りで判断する）。
#
# 状態ファイル（JSON Lines。1 行目はヘッダ
#   {"v":3,"root":n,"phase":"N","milestone":"<確定した milestone。無ければ空>","repo":"<host>/<owner>/<repo>"}、
#   以降は作成・採用した issue を 1 件ずつ追記）:
#   {"key": "phase" | "c<i>" | "c<i>.s<j>", "number": n, "created": true|false, "spec": <作成に使った要素>,
#    "subs": <作成時の sub の件数。c<i> だけ>}
#   再実行時は記録済みの番号を再利用して作り直さない。ただし番号は人が足した行（"number":0 の置き換え）のことがあるので
#   信用しない: 別のキーと同じ番号・ルートと同じ番号は gh を呼ぶ前に止め、記録済みの番号は最初の書き込みの前に実物を読んで、
#   対象リポジトリの open な issue（PR ではない。owner:human の child・sub は closed も可）で、題名が spec の要素と一致する
#   （前後の空白は除いて比べる。GitHub が題名の前後の空白を落とすため）ことを確かめる（再利用した既存の Phase 親は題名が spec に無いので、ルート直下の open な
#   issue であることだけを確かめる）。
#   root・phase・milestone・repo の違い、spec に無いキー（要素数が減った等）、
#   作成済み要素の内容の変更（並べ替えを含む）、作成済みの子の sub の件数の変更（葉の子に sub を足す・sub を足す・
#   減らす）は食い違いとして止める（葉で作った子は Phase 親へ紐付け済みのことがあり、後から sub を足すと sub の
#   揃わない子がルートから辿れてしまうため）。許すのは未作成の要素の変更と、children の末尾への子の追加、
#   未作成の子の sub の追加だけ。repo は別の checkout や GH_REPO の変更で別リポジトリの同じ番号の issue を
#   再利用・紐付けしないために記録する。
#
# 不変条件:
#   - 対象リポジトリは開始時に gh repo view で 1 回だけ決め、以降の gh 呼び出しはすべて --repo <host>/<owner>/<repo>
#     か `gh api --hostname <host> repos/<owner>/<repo>/…` で明示する（{owner}/{repo} の解決に頼らない）。
#   - 題名・本文はシェルで再評価しない（jq が GraphQL の variables として一時ファイルへ直接書き、gh へは --input で渡す。
#     query は整数の添字と固定の文字列だけ）。node id はリポジトリ・ラベルの照合に通ったものだけを使う（実物は未検証の
#     限界: Repository.label(name:) の大小の扱い・部分的な errors での gh の終了コードと出力・1 リクエスト内の mutation が
#     失敗の後ろも続くこと（作成の alias の実行順を含む）。どれも外れれば exit 3 で止まる）。milestone の node id は存在確認の REST 一覧の node_id を使う。
#   - 依存は `## 前提` 節を本文の末尾に足して行頭 `- #N` で全件書く。番号は状態ファイルに記録した検証済みの番号
#     （depends_on のパスで引く）と depends_on_issues だけから組み立てる。本文のコードフェンス・HTML コメントが閉じていない spec と、implement-issue-tree が本文から
#     依存として拾う表現（依存の見出し・`Depends on #N`・兄弟のタスク ID の完了後・前の工程 等）を持つ spec は拒否する。
#     抽出規則は implement-issue-tree の scripts/lib/declared-deps-lib.sh の写しを下の jq に持つ（同居しない配置が
#     あるので source しない。規則を変えたら両方を直す。dev/create-issue-tree/tests が実物と突き合わせる）。
#   - 状態ファイルで created:false を許すのは phase 行（既存の Phase 親の採用）だけ。子・sub の行は作成の記録（created:true と
#     spec・subs）に限り、spec との内容比較と実物の照合を素通りさせない（人が編集した状態ファイルを信用しない）。
#   - 再開時に実物を読む照合（最初の書き込みより前）は、題名・state・PR か・リポジトリに加え、phase:N ラベル（phase 行を含む）、
#     owner ラベルの集合（子・sub。spec の owner と一致）、本文の `## 前提` の依存の集合（子・sub。depends_on の状態ファイルの番号と
#     depends_on_issues から作る期待値と一致）を比べる。追加の gh 呼び出しはせず、題名の照合で読んだ応答だけを使う。本文のバイトは
#     比べない。依存として読まれない書き足し（チェックボックス・文章・HTML コメント・コード・引用の中の #N）では止まらない。
#     前提の節の外でも、依存として読まれる表現（Depends on #N 等）を足すと抽出した集合が変わるので止まる（implement-issue-tree は
#     その依存も拾うため。本文全体を走査する fail-closed）。人が付け替えた場合は実物を spec に戻す。
#     state は open が必須。ただし owner:human の child・sub だけは closed も可（人が作業を済ませて閉じるのが正常な運用）。
#     Phase 親と非人手の issue は open のまま。限界: 取りやめ（not planned 等）で閉じた人手 issue も再開では通り、
#     human-blockers.sh --rejected の棚卸しで拾う。closed の issue を sub-issue へ紐付けられるかは GitHub の仕様に依存する
#     （偽 gh でだけ確かめた。実物は未検証）。
#   - --phase-number と、状態ファイルの再利用した Phase 親（created:false）は phase:N ラベルが必須（起票後の検証と条件をそろえる）。
#     ラベルは自動では付けない（承認を得て利用者が付ける。新しい承認経路を作らない）。
#   - 再開時は状態ファイルの Phase 親を今回の読み取りで確かめ直す（閉じられた・ルートから外された親へは起票しない）。
#   - 紐付けの前に親の sub-issues を読み、紐付いていれば送らない。送った組が ok でなくても、親を読み直して紐付いていれば
#     成功とみなす（保存後に応答が途切れた場合）。node id は番号から毎回対象リポジトリで引き直し、応答の number・
#     repository.nameWithOwner（大小を区別しない）・id の形（^[A-Za-z0-9_=+/-]+$）を確かめる（状態ファイルの値は使わない）。
#     別リポジトリの sub-issue は番号が同じでも別物として除く。要素の repository が無い・形が違う場合は exit 3。
#     100 件を超える親・ルートの取得は同じディレクトリの tree-lib.sh の list_subs（REST・全ページ。repository_url が無い・
#     形式が違う要素、単一の配列でないページは取得の失敗）で行う。tree-lib.sh は同じディレクトリにあるので source する。
#     replaceParent は使わない（別の親に付いた issue を奪わない）。
#   - ラベル名は GitHub と同じく大小を区別せずに比べる（既存の Phase:1 を phase:1 として確保・判定する）。
#   - ラベル（phase:N と spec が使う owner ラベル）は最初の issue 作成より前に確保する。確保できなければ issue を作らない。
#   - milestone を付ける場合は、open な milestone に同じ題名（完全一致）があることを最初の書き込みの前に確かめる。
#   - depends_on_issues の番号は、最初の書き込みの前に重複を除いて 1 件ずつ読み、対象リポジトリの issue（PR ではない。
#     open・closed は問わない）であることを確かめる。番号の決まっている祖先は読む前に拒否する（implement-issue-tree は
#     祖先〔ルート・Phase 親・親 child〕への依存を無視するので、前提に書いても完了条件として効かない）。祖先はルート、確定済みの
#     Phase 親（状態ファイル・--phase-number・探索で決まった番号）、sub に対しては状態ファイルに作成済みと記録された親 child
#     （再開で、未作成の sub が親 child の番号を書いた場合）。番号がまだ無い祖先（Phase 親を新設する初回の実行の Phase 親、
#     新規実行の親 child〔sub より先に同じ実行で作るので、spec を書く時点で番号が無い〕）は比べない。
#     対象は状態ファイルに記録の無い（この実行で作る）要素の分で、どの要素もそれを作る実行で先に確かめる
#     （この検査より前の版で作った要素は確かめられていない）。
#   - 再利用する Phase 親の milestone は未設定のときだけ spec の値を設定し、別の値が付いていれば上書きしない。
#   - 一時ファイルと自分が取ったロックは成否によらず削除する（trap は mktemp・ロックより先に登録）。
#   - ルートは対象リポジトリの確定直後、最初の書き込みより前に読み、repository_url が対象リポジトリを指す open な issue
#     （PR ではない）でなければ止める。保証するのは repository_url の一致だけで、番号の一致や移管された issue の扱いは
#     GitHub の仕様に依存する（受け入れる限界）
#     （SKILL.md Step 2.5 の確認を経ずに Step 5 だけを再実行しても、閉じたルートや PR の下へ起票しない）。
#   - 状態ファイル・ロック・一時ファイルは利用者専用にする（umask 077。既存の状態ファイルはグループ・他者の権限を外す）。
#     状態ファイルは spec の題名・本文を写して持つため、共有の一時ディレクトリでも他の利用者に読ませない。
#
# 終了コード: 0 完了 / 1 引数・spec・状態ファイルの不正、ロックが既にある、状態ファイルと対象リポジトリの食い違い、
#            ルートが open な issue でない（closed・PR）、Phase 親が不適（指定した親・状態ファイルの親が閉じている・
#            ルート直下に無い）、状態ファイルの番号が実物と合わない（題名の違い・closed〔owner:human の child・sub は除く〕・PR・別リポジトリ）、milestone が
#            open で実在しない、depends_on_issues の番号が PR・別リポジトリの issue（repository_url の無い応答を含む）・
#            ルート・確定済みの Phase 親・sub の作成済みの親 child（この実行では GitHub へ書き込んでいない）/
#            2 前提不備（gh・jq が使えない・tree-lib.sh を読み込めない／list_subs を定義していない）/
#            3 GitHub 操作の失敗（照合で判断できない・rate limit の待ちの上限超えを含む。対象リポジトリの確定・読み取り〔ルートの応答が対象リポジトリの issue と確かめられない
#              〔repository_url が無い・形式違い・別リポジトリ・1 件のオブジェクトでない〕・sub_issues の応答の崩れ・depends_on_issues の番号を読めない・応答の形が崩れている
#              〔対象リポジトリの issue だが番号が違う等〕場合を含む。このときは書き込み前〕・ラベル・作成・番号の抽出・紐付け・
#              状態ファイルへの追記。
#              途中まで作成済みのことがあるので、同じ spec と状態ファイルで再実行する。作成と記録の間の失敗は下記）/
#            129・130・143 HUP・INT・TERM で中断（途中まで作成済みのことがある。issue の作成中だった場合は下記）。
# 成功時の stdout 最終行: result=created root=<n> phase=<N> phase_number=<n> children=<k>。エラーは stderr へ出す。
#
# 作成と記録の間の失敗（exit 3。stderr に状態ファイルへ記録する 1 行の JSON を要素ごとに出す。バッチの一部だけ成功した
# ときは、番号のある要素をすぐ記録し、記録できなかった要素の分だけ出す）:
#   - 番号が分かる追記の失敗: 作った issue の番号入りの行を（残りの要素の分も）出す。書けない原因を直し、状態ファイルの
#     末尾の書きかけの行（最後の改行より後ろ）を消してからその行を足し、再実行する。
#   - 番号が分からない失敗（alias の errors・応答の喪失・番号の抽出の失敗。errors 以外は何も足さずの再実行でも照合される）: "number":0 の行を出す。実物を確かめ、作られていれば 0 を
#     その番号に置き換えて足し、作られていなければ何も足さずに再実行する（0 のまま足すと解析できない行として止まる。
#     別の要素の番号・無関係な issue の番号を書くと、再実行が上の照合で止まる）。
# 応答の喪失と rate limit: バッチを送る直前に、送るキーを <状態ファイル>.inflight（JSON 1 個。状態ファイルの形式は変えない）へ
#   書く。応答を得られなかった（lost）・alias が null で errors が無い（unknown）・rate limit を受けた・番号は分かったが追記できなかった要素のキーだけを残し、全件を
#   記録したら消す。再実行は送り直す前に、送ってから 30 秒の猶予を置いて、記録の floor（送る前に読んだ最新の issue 番号。全件を記録したバッチの最大の番号まで進める）より
#   新しい issue を新しい順に 50 件ずつ最大 10 ページ走査し、本文 1 行目の起票マーカーと題名が一致する issue を探す。候補 0 件は
#   未作成として送る・1 件は作成済みとして記録する・それ以外（複数・別のキーで記録済み・走査が上限・取得の失敗・応答の崩れ）は
#   送らずに exit 3 で止まる（記録は残す）。照合の対象は応答の無いバッチ・alias が null で errors が無い要素・rate limit の要素で、alias の errors
#   は照合しない（再実行で作り直す。下の限界）。rate limit（429、403 の retry-after・x-ratelimit-remaining: 0・
#   message、alias の type RATE_LIMITED）は retry-after → reset → 60 秒から倍々の秒数を、1 バッチ 5 回・合計 900 秒まで中断できる
#   sleep で待ち、照合してから未作成の要素だけを送り直す。超えるなら待たずに exit 3。
#   .inflight は送った要素ごとの spec（elems）も持つ。照合で 1 件だけ見つかった候補は、elems と今の spec が同じで、状態ファイルの
#   照合と同じ実物の検証（open・題名・phase ラベル・owner ラベル・前提）に通るときだけ記録する。通らなければ記録も送信もせず exit 3。
#   未検証（偽 gh でだけ確かめた）: gh api -i の出力の形・エラー時の終了コードと出力・RATE_LIMITED の errors の形・
#   issues(orderBy: CREATED_AT) の作成直後の反映の遅れ。紐付け・node id の読み取りの rate limit は待たない
#   （再実行が親の sub-issues を読み直すので二重にはならない）。
# issue の作成中の HUP・INT・TERM（exit 129・130・143）: bash は gh の終了を待ってから trap を動かすので、gh が応答を
#   出していれば alias ごとに番号を取り出して状態ファイルへ記録し、記録したことを stderr に書いて終える（記録できなければ
#   番号入りの行を出す）。gh も止められて応答が無ければ、バッチの全要素について上と同じ "number":0 の行と案内を出し、
#   .inflight を残す（再実行が照合する）。rate limit の待ちの最中なら、待っている要素の行を出して終える。
# 既知の限界: alias の errors の要素を記録せずに再実行すると、同じ要素をもう一度作り、先に作られた issue はどこにも紐付かないまま残る
#   （ルートから辿れないので implement-issue-tree の対象にはならない。見つけたら閉じる）。issue の作成が成功してから
#   追記するまでの間にプロセスが trap を通らずに落ちた場合（SIGKILL 等）は stderr の行が出ないが、.inflight が残れば再実行が照合する。
#   SIGKILL 等で trap が動かずに終わるとロックが残る（次の実行が exit 1 で知らせるので、実行中でないことを確かめて消す）。
#   .inflight は残るので、再実行が照合する（走査は 500 件まで）。
#   兄弟のタスク ID の規則は、実際の兄弟の ID（既存の子・別 Phase の親を含む）ではなく ID の形全般で判定するので、
#   実物の抽出より広く拒否する（拒否された表現は言い換える）。
#
# set -e は使わない。各所の `|| die ...` で失敗を明示処理する。単体実行用であり source しない。
# bash 3.2（macOS 標準）で動くよう、連想配列・mapfile・${var,,}・flock を使わない。
set -uo pipefail
# 作るファイル・ディレクトリ（状態ファイル・ロック・一時ファイル）を利用者専用にする（呼び出し元の umask に依らない）
umask 077

die() {
  local code="$1"
  shift
  echo "エラー: $*" >&2
  exit "${code}"
}

USAGE='使い方: create-phase-issues.sh --root <n> --phase <N> --spec <spec.json> --state <状態ファイル> [--phase-number <n>] [--milestone <名前>] [--repo <host/owner/repo>]'

ROOT_NUMBER=''
PHASE=''
SPEC=''
STATE=''
PHASE_NUMBER_ARG=''
MILESTONE_ARG=''
HAVE_MILESTONE_ARG=0
REPO_ARG=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --root | --phase | --spec | --state | --phase-number | --milestone | --repo)
      [[ $# -ge 2 ]] || die 1 "$1 に値がありません。${USAGE}"
      case "$1" in
        --root) ROOT_NUMBER="$2" ;;
        --phase) PHASE="$2" ;;
        --spec) SPEC="$2" ;;
        --state) STATE="$2" ;;
        --phase-number) PHASE_NUMBER_ARG="$2" ;;
        --repo) REPO_ARG="$2" ;;
        --milestone)
          MILESTONE_ARG="$2"
          HAVE_MILESTONE_ARG=1
          ;;
      esac
      shift 2
      ;;
    *) die 1 "未知の引数: $1。${USAGE}" ;;
  esac
done
[[ "${ROOT_NUMBER}" =~ ^[1-9][0-9]*$ ]] || die 1 "--root は正整数で指定してください。${USAGE}"
[[ "${PHASE}" =~ ^[1-9][0-9]*$ ]] || die 1 "--phase は先頭 0 の無い正整数で指定してください（01・0 は不可）。${USAGE}"
[[ -z "${PHASE_NUMBER_ARG}" || "${PHASE_NUMBER_ARG}" =~ ^[1-9][0-9]*$ ]] \
  || die 1 "--phase-number は正整数で指定してください。"
[[ -z "${REPO_ARG}" || "${REPO_ARG}" =~ ^[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ ]] \
  || die 1 "--repo は host/owner/repo の形式で指定してください。${USAGE}"
[[ -n "${SPEC}" ]] || die 1 "--spec がありません。${USAGE}"
# 書き込みどうしの間隔（秒）。字句（1〜2 桁の数字）で検査してから算術に使い、最初の gh 呼び出しより前に拒否する
WRITE_INTERVAL="${WRITE_INTERVAL_SEC-1}"
[[ -n "${WRITE_INTERVAL}" ]] || WRITE_INTERVAL=1
[[ "${WRITE_INTERVAL}" =~ ^[0-9]{1,2}$ ]] && [[ $((10#${WRITE_INTERVAL})) -le 60 ]] \
  || die 1 "WRITE_INTERVAL_SEC は 0〜60 の整数で指定してください（既定 1。0 は待たないのでテスト専用）。書き込みは行っていません。"
WRITE_INTERVAL=$((10#${WRITE_INTERVAL}))
[[ -n "${STATE}" ]] || die 1 "--state がありません。${USAGE}"
# ハイフンで始まる相対パスは ./ を付けて 1 回だけ正規化する。以降は jq・chmod・dirname・mkdir・rmdir・rm（ロックは
# <状態ファイル>.lock）に位置引数で渡すので、そのままではオプションとして解釈される（jq は Unknown option、mkdir・dirname は
# illegal option）。`--` はコマンドと版によって効くか確かでないので頼らない
[[ "${SPEC}" == -* ]] && SPEC="./${SPEC}"
[[ "${STATE}" == -* ]] && STATE="./${STATE}"
[[ -f "${SPEC}" && -r "${SPEC}" ]] || die 1 "spec を読めません: ${SPEC}"
# 状態ファイルはシンボリックリンクを辿らない（共有の一時ディレクトリで、他人が置いたリンク先へ書き込まないように）
if [[ -L "${STATE}" ]]; then
  die 1 "状態ファイルにシンボリックリンクは使えません: ${STATE}"
elif [[ -e "${STATE}" ]]; then
  [[ -f "${STATE}" ]] || die 1 "状態ファイルが通常のファイルではありません: ${STATE}"
  [[ "${SPEC}" -ef "${STATE}" ]] && die 1 "spec と状態ファイルに同じファイルは使えません。"
  # 前回の実行や利用者が作った既存のファイルは umask の対象外なので、グループ・他者の権限を外してから使う
  # （空のファイルも。ヘッダを > で書いてもモードは変わらない）。所有者が違う等で外せなければ使わない
  chmod go-rwx "${STATE}" 2>/dev/null || die 1 "状態ファイルのグループ・他者の権限を外せません（所有者が違う等）: ${STATE}"
  [[ -r "${STATE}" && -w "${STATE}" ]] || die 1 "状態ファイルを読み書きできません: ${STATE}"
else
  STATE_DIR=$(dirname "${STATE}")
  [[ -d "${STATE_DIR}" && -w "${STATE_DIR}" ]] || die 1 "状態ファイルを作るディレクトリに書けません: ${STATE_DIR}"
fi

# gh・jq の欠落は前提不備（exit 2）にする
command -v gh >/dev/null 2>&1 || die 2 "gh が見つかりません。"
command -v jq >/dev/null 2>&1 || die 2 "jq が見つかりません。"

# tree-lib.sh（list_subs）は、このスクリプトの実体と同じディレクトリのものだけを読む（作業ディレクトリ相対では探さない）。
# 環境から持ち込まれた関数・ガード変数は消してから読み、定義を確かめる
SCRIPT_PATH="${BASH_SOURCE[0]}"
HOPS=0
while [[ -L "${SCRIPT_PATH}" ]]; do
  HOPS=$((HOPS + 1))
  [[ "${HOPS}" -le 40 ]] || die 2 "スクリプトの symlink の連なりが 40 段を超えます。"
  LINK=$(readlink -- "${SCRIPT_PATH}") || die 2 "スクリプトの symlink を読めません。"
  case "${LINK}" in
    /*) SCRIPT_PATH="${LINK}" ;;
    *) SCRIPT_PATH="$(dirname -- "${SCRIPT_PATH}")/${LINK}" ;;
  esac
done
SCRIPT_DIR=$(unset CDPATH; cd -P -- "$(dirname -- "${SCRIPT_PATH}")" >/dev/null 2>&1 && pwd -P) || die 2 "スクリプトの場所を決められません。"
unset TREE_LIB_LOADED CELL
unset -f list_subs count_open_desc
# shellcheck source=tree-lib.sh
source "${SCRIPT_DIR}/tree-lib.sh" 2>/dev/null || die 2 "tree-lib.sh を読み込めません。"
declare -F list_subs >/dev/null || die 2 "読み込んだ tree-lib.sh が list_subs を定義していません。"

# trap を mktemp・ロックより先に登録する（2 回目の mktemp 失敗でも作成済みファイルを削除するため）。
# ロックは自分が作った場合（LOCK_HELD=1）だけ消す（拒否された 2 本目が 1 本目のロックを消さないように）。
# INT・TERM・HUP は on_signal で作成中の issue の記録を済ませてから exit し、EXIT の trap を通す。
# 一時ファイルの場所は雛形で明示する（macOS の mktemp は引数無しだと TMPDIR を無視して /var/folders に作り、テストが
# TMPDIR を見ても残存を検出できない）
SPEC_SNAP=''
REQ_FILE=''
OUT_FILE=''
SCAN_FILE=''
INFLIGHT="${STATE}.inflight"
INFLIGHT_TMP=''
LOCK_DIR="${STATE}.lock"
LOCK_HELD=0
# 送信中のバッチのキー（空白区切り。キーは phase|cI|cI.sJ だけ）。送る直前に入れ、全件を記録するか報告したら空にする
CUR_KEYS=''
# rate limit の待ちの最中の未確定のキー（空白区切り）。CUR_KEYS が空の間だけ意味を持つ
WAIT_KEYS=''
SLEEP_PID=''
# 直近のバッチで rate limit の応答を受けた要素のキー（空白区切り）と、rate limit 以外で未確定になった要素の有無（settle_batch が設定）
SETTLE_RL_KEYS=''
SETTLE_BAD=0
# 応答を得られなかったバッチを再実行が照合する前に待つ秒数・rate limit の待ちの上限（1 バッチあたりの回数と合計秒数）
RECONCILE_GRACE=30
RATE_RETRY_MAX=5
RATE_WAIT_TOTAL_MAX=900
cleanup() {
  [[ -n "${SLEEP_PID}" ]] && kill "${SLEEP_PID}" 2>/dev/null
  rm -f "${SPEC_SNAP}" "${REQ_FILE}" "${OUT_FILE}" "${SCAN_FILE}" "${INFLIGHT_TMP}"
  if [[ "${LOCK_HELD}" == 1 ]]; then
    rm -f "${LOCK_DIR}/owner"
    rmdir "${LOCK_DIR}" 2>/dev/null
  fi
}
# HUP・INT・TERM の処理。送信中のバッチ（CUR_KEYS）があれば、応答（OUT_FILE）から alias ごとに番号を取り出して状態ファイルへ
# 記録し、記録できなかった要素は "number":0 または番号入りの行と案内を stderr に出す。state_add・die は使わない
# （それらの exit 3 でシグナルの終了コードを置き換えないため）。settle_batch が使う関数は後で定義するが、
# CUR_KEYS が入るのはそれらの定義の後なので、空のときは呼ばない
on_signal() {
  local code="$1" name="$2" k
  trap '' HUP INT TERM
  if [[ -z "${CUR_KEYS}" ]]; then
    if [[ -n "${WAIT_KEYS}" ]]; then
      echo "中断: ${name} を受けた。rate limit の待ちの最中で、未確定の要素（${WAIT_KEYS}）は ${INFLIGHT} に残した。同じ spec と状態ファイルで再実行すると、作られたかを照合してから送る。" >&2
      for k in ${WAIT_KEYS}; do state_line "${k}" 0 true >&2 || true; done
    else
      echo "中断: ${name} を受けた（issue の作成中ではない）。同じ spec と状態ファイルで再実行する。" >&2
    fi
    exit "${code}"
  fi
  if settle_batch "中断: ${name} を受けた。"; then
    echo "中断: ${name} を受けた。作成中だったバッチ（${CUR_KEYS}）は状態ファイルに記録済み。同じ spec と状態ファイルで再実行する。" >&2
  elif [[ -n "${SETTLE_RL_KEYS}" ]]; then
    echo "中断: ${name} を受けた。rate limit の応答を受けた要素（${SETTLE_RL_KEYS}）は ${INFLIGHT} に残した。同じ spec と状態ファイルで再実行すると照合してから送る。" >&2
  fi
  CUR_KEYS=''
  exit "${code}"
}
trap cleanup EXIT
trap 'on_signal 129 HUP' HUP
trap 'on_signal 130 INT' INT
trap 'on_signal 143 TERM' TERM
SPEC_SNAP=$(mktemp "${TMPDIR:-/tmp}/cpi.XXXXXX") || die 1 "一時ファイルを作成できません。中止します。"
REQ_FILE=$(mktemp "${TMPDIR:-/tmp}/cpi.XXXXXX") || die 1 "一時ファイルを作成できません。中止します。"
OUT_FILE=$(mktemp "${TMPDIR:-/tmp}/cpi.XXXXXX") || die 1 "一時ファイルを作成できません。中止します。"
SCAN_FILE=$(mktemp "${TMPDIR:-/tmp}/cpi.XXXXXX") || die 1 "一時ファイルを作成できません。中止します。"

# spec は開始時に 1 回だけ読み、以降は複製を使う（実行中にファイルが書き換わっても検証済みの内容で起票する）
jq . "${SPEC}" >"${SPEC_SNAP}" 2>/dev/null || die 1 "spec を JSON として解析できません: ${SPEC}"
[[ "$(jq -s 'length' "${SPEC_SNAP}")" == 1 ]] || die 1 "spec は JSON の値を 1 つだけ持つファイルにしてください。"

# ---- jq の共通定義 ----
# fenceof・stripcode と dd* は implement-issue-tree の scripts/lib/declared-deps-lib.sh（DD_JQ_HEAD・DD_JQ_TAIL）の写し。
# そちらが本文から依存を拾う。implement-issue-tree が同居しない配置でも同じ判定をするため source せずに持つ。
# 写した部分は、名前に dd を付けたこと（fenceof・stripcode は無印のまま）、表（兄弟のタスク ID）を ddme に固定したこと、
# 依存の見出しの有無（.dep）と閉じていない HTML コメントの有無（.cmt）を返すことだけが違う。正本の #940（HTML コメントの
# 除外）以降の版で、ddcodespans・ddmaskcode・dduncomment・ddahead・ddcu・ddbound・ddclassify も正本の写し。
# 正本との一致は dev/create-issue-tree/tests/create-phase-issues.test.mjs (p3) が実物の抽出との比較で固定する。ddme はタスク ID の形全般（A-1 等）を 1 つの兄弟とし、前の工程も有るとみなす
# （spec の時点では兄弟の番号も、再利用する Phase 親の既存の子の ID も分からないため、拾われ得る表現を広く拒否する）。
IFS= read -r -d '' JQ_DEFS <<'JQ' || true
def fenceof: (capture("^[ ]{0,3}(?<f>\\x60{3,}|~{3,})") | .f) // null;
def ddcodespans: . as $s | [match("\\x60+"; "g") | {o: .offset, l: .length}] as $r
| def go($i): if $i >= ($r | length) then []
else (first(range($i + 1; $r | length) | select($r[.].l == $r[$i].l)) // null) as $j
| if $j == null then go($i + 1) else [[$r[$i].o, $r[$j].o + $r[$j].l]] + go($j + 1) end end;
go(0);
def stripcode: . as $s | ddcodespans as $c | reduce ($c | reverse[]) as $x ($s; .[:$x[0]] + ($s[$x[0]:$x[1]] | gsub("[^\n]"; "")) + .[$x[1]:]);
def ddrefs: [scan("#([0-9]+)") | .[0] | tonumber];
def ddrun: "(#[0-9]+(?:(?:[ \t,、/]|and|および|及び)+#[0-9]+)*)";
def ddinline: gsub("(?i)(?:\\b(?:not|no longer|never)\\b|n\\x27t)(?:[ \t]+[A-Za-z]+)?[ \t]+(?:depends on|blocked by)[ \t]*:?[ \t]*" + ddrun; "") | [scan("(?i)(?:depends on|blocked by)[ \t]*:?[ \t]*" + ddrun) | .[0] | ddrefs[]];
def ddneg: test("(?i)関連|参考|参照|任意|なし|不要|\\b(related|see also|optional|none|no longer|not|never|unnecessary)\\b|n\\x27t");
def ddlinehead: [scan("^[ \t]*(?:(?:[-*+]|[0-9]+[.)])[ \t]+)?(?:\\[[ xX]\\][ \t]+)?" + ddrun) | .[0] | ddrefs[]];
def ddidend: "(?:[^A-Za-z0-9_-]|$)";
def ddsibpat($id): "(?:前の?工程|前段)[ \t]*[（(][ \t]*" + $id + "[ \t]*[）),、]"
+ "|(?:^|[^A-Za-z0-9_-])" + $id + "[ \t]*[）)]?[ \t]*(?:の(?:結果|成果物|成果|実装|出力|内容)?を(?:踏まえ|前提|受け)|を(?:踏まえ|前提)|の(?:完了)?後|(?:完了|マージ)後|が(?:完了|マージ)(?:して|した|され))"
+ "|(?i:after|depends on|blocked by|builds on|requires)[ \t]+" + $id + ddidend;
def ddsibhead($id): "^[ \t]*(?:(?:[-*+]|[0-9]+[.)])[ \t]+)?(?:\\[[ xX]\\][ \t]+)?" + $id + ddidend;
def ddprevword: test("前の?工程(?:[ \t]*$|[ \t]*[^ \t（(])");
def ddsibrefs($me; $insec; $prev): . as $t | if ($me.s | length) == 0 or ($t | ddneg) then [] else
[$me.s[] | select(. as $e | $t | test(ddsibpat($e[0]) + (if $insec then "|" + ddsibhead($e[0]) else "" end))) | .[1]] as $hit
| $hit + (if $prev and $me.p > 0 and ($t | ddprevword) then [$me.p] else [] end) end;
def ddextract($t): (if .in and ($t | ddneg | not) then .d += ($t | ddlinehead) else . end) | .d += ($t | ddinline) | .in as $insec | .me as $me | .d += ($t | ddsibrefs($me; $insec; true));
def ddflush: if (.buf | length) == 0 then . else (.buf | join("\n") | stripcode | split("\n")) as $ls | reduce $ls[] as $t (.; ddextract($t)) | .buf = [] end;
def ddme: {s: [["[A-Z][A-Z0-9]{0,19}(?:-[0-9]{1,6}){1,4}", 1]], p: 1};
def ddmaskcode: . as $s | ddcodespans as $c | reduce ($c | reverse[]) as $x ($s; .[:$x[0]] + ($s[$x[0]:$x[1]] | gsub("[^\n]"; " ")) + .[$x[1]:]);
def dduncomment($pre; $post; $from): . as $l | ($pre | length) as $n | ($pre + $l + "\n" + $post | ddmaskcode | .[$n:$n + ($l | length)]) as $m | ($m[$from:] | split("<!--")) as $p | if ($p | length) < 2 then {t: $l, open: false}
else ($from + ($p[0] | length)) as $i | ($l[$i + 4:] | split("-->")) as $q
| if ($q | length) < 2 then {t: $l[:$i], open: true}
else ($i + 4 + ($q[0] | length) + 3) as $e | ($l[:$i] + $l[$e:]) | dduncomment($pre; $post; $i) end end;
def ddahead($L; $k): (first(range($k + 1; $L | length) | select($L[.] | sub("\r$"; "") | test("^[ ]{0,3}>|^[ \t]*$|^[ ]{0,3}#{1,6}([ \t]|$)|^[ \t]*(?:[-*+]|[0-9]+[.)])[ \t]|^[ ]{0,3}(?:\\x60{3,}|~{3,})"))) // ($L | length)) as $e | [$L[$k + 1:$e][] | sub("\r$"; "")] | join("\n");
def ddcu(pre; post): . as $l | if contains("<!--") | not then {t: $l, open: false} else dduncomment(pre; post; 0) end;
def ddbound: test("^[ ]{0,3}#{1,6}([ \t]|$)|^[ \t]*(?:[-*+]|[0-9]+[.)])[ \t]");
# 本文 1 つを declared-deps-lib.sh と同じ手順（HTML コメントの除外を含む）で走査し、閉じていないフェンス・閉じていない
# HTML コメント・依存の見出しの有無・拾われる依存を返す
def ddclassify($l): if ($l | test("^[ ]{0,3}>")) or ($l | test("^[ \t]*$")) then ddflush
elif ($l | test("^[ ]{0,3}#{1,6}([ \t]|$)")) then ddflush
| .in = ($l | stripcode | test("^[ ]{0,3}#{1,6}[ \t]*(依存|依存関係|前提|Depends on|Dependencies|Blocked by)[ \t]*:?[ \t]*$"; "i"))
| .dep = (.dep or .in)
| .d += ($l | stripcode | ddinline)
| .me as $me | .d += ($l | stripcode | ddsibrefs($me; false; false))
elif ($l | test("^[ \t]*(?:[-*+]|[0-9]+[.)])[ \t]")) then ddflush | .buf = [$l]
else .buf += [$l] end;
def scanbody: split("\n") as $L
| (reduce range(0; $L | length) as $k ({in: false, fence: null, cmt: false, buf: [], d: [], me: ddme, dep: false};
($L[$k] | sub("\r$"; "")) as $l | (.buf | join("\n") + "\n") as $pre
| ($l | fenceof) as $f
| if .cmt then
(if ($l | contains("-->")) then ($l | split("-->")) as $q | .cmt = false | ($l[($q[0] | length) + 3:] | ddcu($pre; ddahead($L; $k))) as $u | ddclassify($u.t) | .cmt = $u.open else ddflush end)
elif .fence != null then
(if $f != null and ($f[0:1] == .fence[0:1]) and (($f | length) >= (.fence | length)) and ($l | test("^[ ]{0,3}[\\x60~]+[ \t]*$")) then .fence = null else . end)
elif $f != null then ddflush | .fence = $f
elif ($l | test("^[ ]{0,3}>")) or ($l | test("^[ \t]*$")) then ddflush
else ($l | ddcu(if $l | ddbound then "" else $pre end; ddahead($L; $k))) as $u | ddclassify($u.t) | .cmt = $u.open
end) | ddflush)
| {fence, dep, cmt, deps: (.d | map(select(. > 0)) | unique)};
def ctrl: explode | any(.[]; . < 32 or . == 127);
def ownerof: if has("owner") then .owner else "" end;
# 配列のキーは省略だけを空配列にする（`// []` は false・null も置き換えてしまう。値の型は spec の検証で配列に限る）
def arr($k): if has($k) then .[$k] else [] end;
def norm: {title, body, owner: ownerof, depends_on: arr("depends_on"), depends_on_issues: arr("depends_on_issues")};
# 要素のパス（"c<i>" / "c<i>.s<j>"。状態ファイルのキーと同じ）を作成順の位置 [i, j] にする（child の j は -1）。
# 作成順は phase → c0 → c0.s0 → c0.s1 → … → c1 → … なので、位置の辞書順の大小がそのまま作成の前後になる。形式が違えば null
def refpos: if type != "string" then null
  else (capture("^c(?<i>0|[1-9][0-9]{0,5})(\\.s(?<j>0|[1-9][0-9]{0,5}))?$") // null)
    | if . == null then null else [(.i | tonumber), (if .j == null then -1 else (.j | tonumber) end)] end end;
def elem($k):
  if $k == "phase" then (.phase | {title, body})
  else ($k | capture("^c(?<i>[0-9]+)(\\.s(?<j>[0-9]+))?$")) as $c
    | if $c.j == null then (.children[$c.i | tonumber] | norm)
      else (.children[$c.i | tonumber].subs[$c.j | tonumber] | norm) end
  end;
# key の issue の本文に `## 前提` として書く依存の番号の集合。作成（send_batch）と再開時の本文の照合で同じ式を使う。
# $m は状態ファイルの {キー: 番号}。depends_on の参照先が $m に無ければ error
def expdeps($k; $m): elem($k) as $e
  | if $k == "phase" then [] else [$e.depends_on[] | $m[.]] + $e.depends_on_issues end
  | if any(.[]; type != "number") then error("依存先の番号が状態ファイルに無い") else unique end;
# 子（c<i>）の sub の件数。norm は sub を比較に含めないため、状態ファイルへ別に記録して照合する
def nsubs($k): .children[$k[1:] | tonumber] | arr("subs") | length;
JQ

# ---- spec の全件検証（gh を呼ぶ前に、エラーをすべて列挙して止める）----
IFS= read -r -d '' JQ_VALIDATE <<'JQ' || true
def keyerr($p; $allowed): [keys[] | select(. as $k | any($allowed[]; . == $k) | not)
  | "\($p).\(.): 未知のキー" + (if . == "depends_on_children" then "（廃止。依存は depends_on に要素のパス \"c<i>\" / \"c<i>.s<j>\" で書く）" else "" end)];
def chk_title($p):
  if type != "string" then ["\($p).title: 文字列ではない"]
  elif test("\\A\\s*\\z") then ["\($p).title: 空"]
  elif ctrl then ["\($p).title: 改行・制御文字を含む"]
  elif length > 256 then ["\($p).title: 256 文字を超える"]
  else [] end;
def chk_body($p):
  if type != "string" then ["\($p).body: 文字列ではない"]
  elif test("\\A\\s*\\z") then ["\($p).body: 空"]
  elif (explode | any(.[]; . == 0)) then ["\($p).body: NUL を含む"]
  elif length > 60000 then ["\($p).body: 60000 文字を超える"]
  else scanbody as $r
    | (if $r.fence != null then ["\($p).body: コードフェンス（\($r.fence)）が閉じていない"] else [] end)
    + (if $r.cmt then ["\($p).body: HTML コメント（<!--）が閉じていない（末尾の ## 前提 がコメントに飲まれ、依存が黙って消える）"] else [] end)
    + (if $r.dep then ["\($p).body: 依存の見出し（前提・依存・Depends on 等）を本文に書かない。依存は depends_on / depends_on_issues に書く"] else [] end)
    + (if ($r.deps | length) > 0 then ["\($p).body: implement-issue-tree に依存として読まれる表現がある（Depends on #N・blocked by #N・タスク ID〔A-1 等〕の完了後・after A-1・前の工程 等。コード・引用の外）。言い換え、依存は depends_on / depends_on_issues に書く"] else [] end)
  end;
def chk_owner($p):
  ownerof as $o
  | if $o == "owner:joint" then ["\($p).owner: \($joint_msg)"]
    elif ($o | type) != "string" or (any(("", "owner:human"); . == $o) | not)
    then ["\($p).owner: \"\" / \"owner:human\" のどちらかにする"] else [] end;
# depends_on: 要素のパスの配列。$self は自分の位置（refpos と同じ形）、$root は spec 全体。
# 指せるのは作成順で自分より先に作られる要素（同じ親の先行 sub・先行する child とその sub）だけ。sub から自分の親 child は
# 作成順では先だが祖先なので拒否する（implement-issue-tree は祖先への依存を無視するので、書いても完了条件として効かない）
# 参照先の child の sub-issue の数。参照先そのものが不正（オブジェクトでない・subs が配列でない）なら 0 とみなし、
# jq を止めずに「spec に無い要素」として一覧へ出す（参照先の不正は参照先の位置でも別に報告される）
def nsub_safe: if type == "object" and ((.subs // []) | type) == "array" then (.subs // [] | length) else 0 end;
def chk_deps($p; $self; $root):
  if (has("depends_on") | not) then []
  elif (.depends_on | type) != "array" then ["\($p).depends_on: 配列ではない"]
  else [.depends_on[] as $r | ($r | refpos) as $q
    | if $q == null then "\($p).depends_on: \($r | tojson) は要素のパス（\"c<i>\" / \"c<i>.s<j>\"。例 \"c0\"・\"c1.s0\"）ではない（整数の添字は使えない）"
      elif $q[0] >= ($root.children | length) or ($q[1] >= 0 and $q[1] >= ($root.children[$q[0]] | nsub_safe))
      then "\($p).depends_on: \($r | tojson) は spec に無い要素"
      elif $q[0] == $self[0] and $q[1] == -1 and $self[1] >= 0 then "\($p).depends_on: \($r | tojson) は自分の親 child（祖先）は指せない（implement-issue-tree は祖先への依存を無視するので、書いても完了条件として効かない）"
      elif ($q < $self | not) then "\($p).depends_on: \($r | tojson) は自分か、作成順で自分より後に作られる要素（自己参照・前方参照・自分の sub）"
      else empty end]
  end;
# issue 番号の配列。数値は表記でも検査する。jq 1.7 は入力の表記を保つため、`5.0`・`1e1` は `. == floor` を通るのに tostring が
# "5.0"・"1E+1" のままで、本文（- #5.0）に表記ごと出てしまう
# （`1e0` のように整数へ正規化される表記と、表記を保たない jq 1.6 では整数として通り、出力も整数になる）
def chk_issues($p):
  if (has("depends_on_issues") | not) then []
  elif (.depends_on_issues | type) != "array" then ["\($p).depends_on_issues: 配列ではない"]
  else [.depends_on_issues[] | select((type != "number") or ((tostring | test("^[1-9][0-9]*$")) | not) or (. > 9007199254740991))
    | "\($p).depends_on_issues: \(tojson) は正整数の整数表記ではない"] end;
# $self は自分の位置（child は [i, -1]、sub は [i, j]）、$root は spec 全体
def chk_node($p; $self; $child; $root):
  if type != "object" then ["\($p): オブジェクトではない"]
  else keyerr($p; ["title", "body", "owner", "depends_on", "depends_on_issues"] + (if $child then ["subs"] else [] end))
    + (.title | chk_title($p)) + (.body | chk_body($p))
    + chk_owner($p) + chk_deps($p; $self; $root) + chk_issues($p)
    + (if $child and has("subs") then
      (if (.subs | type) != "array" then ["\($p).subs: 配列ではない"]
      else (if (.subs | length) > 0 and ownerof != "" then ["\($p).owner: sub-issue を持つ子には owner を付けない（\"\" にし、sub ごとに付ける）"] else [] end)
        + ([.subs | to_entries[] | .key as $j | .value | chk_node("\($p).subs[\($j)]"; [$self[0], $j]; false; $root)] | add // [])
      end)
    else [] end)
  end;
. as $root
| if type != "object" then ["spec: オブジェクトではない"]
else keyerr("spec"; ["milestone", "phase", "children"])
  + (if has("milestone") then
    (.milestone | if type != "string" then ["milestone: 文字列ではない"]
      elif ctrl then ["milestone: 改行・制御文字を含む"] elif length > 255 then ["milestone: 255 文字を超える"] else [] end)
  else [] end)
  + (if $has_ms == "1" and has("milestone") and .milestone != $ms then ["milestone: --milestone と spec の値が違う"] else [] end)
  + (if $has_ms == "1" then ($ms | if ctrl then ["--milestone: 改行・制御文字を含む"] elif length > 255 then ["--milestone: 255 文字を超える"] else [] end) else [] end)
  + (if has("phase") then
    (.phase | if type != "object" then ["phase: オブジェクトではない"]
      else keyerr("phase"; ["title", "body"]) + (.title | chk_title("phase")) + (.body | chk_body("phase"))
        + (if (.title | type) == "string" and (.title | startswith("feat(phase-" + $phase + "):") | not)
          then ["phase.title: feat(phase-\($phase)): で始める（再実行・棚卸しで Phase 親として見つけるため）"] else [] end)
      end)
  else [] end)
  + (if (.children | type) != "array" or (.children | length) == 0 then ["children: 1 件以上の配列にする"]
  else ([.children | to_entries[] | .key as $i | .value | chk_node("children[\($i)]"; [$i, -1]; true; $root)] | add // []) end)
end
JQ

# owner:joint を拒否するときの案内（spec の検証と、下の値の検査で同じ文を出す）
JOINT_MSG="owner:joint は新規に発行しない。人とエージェントの作業が混ざるタスクは、準備 → 人の作業（owner:human）→ 反映の 3 段の子 issue に分け、depends_on で繋ぐ（SKILL.md Step 1）。既存ツリーに残る owner:joint は implement-issue-tree の skipLabels で待たせる"
ERRORS=$(jq -r --arg phase "${PHASE}" --arg ms "${MILESTONE_ARG}" --arg has_ms "${HAVE_MILESTONE_ARG}" --arg joint_msg "${JOINT_MSG}" \
  "${JQ_DEFS} ${JQ_VALIDATE} | .[]" "${SPEC_SNAP}") \
  || die 1 "spec の検証に失敗しました（jq の異常終了）。gh は呼んでいません。"
if [[ -n "${ERRORS}" ]]; then
  printf '%s\n' "${ERRORS}" | sed 's/^/spec: /' >&2
  die 1 "spec が不正です（上の一覧）。gh は呼んでいません。"
fi

# spec が使う owner ラベルを集め、値を確かめる（spec の検証でも拒否しているが、ラベルの確保は書き込みなので、
# 色を決められない値はロック・gh より前に止める）
OWNER_LIST=()
OWNERS=$(jq -r '[.children[] | (if has("owner") then .owner else "" end), ((if has("subs") then .subs else [] end)[] | (if has("owner") then .owner else "" end))]
  | map(select(. != "")) | unique | .[]' "${SPEC_SNAP}") || die 1 "spec の owner を読めません。gh は呼んでいません。"
while IFS= read -r OWNER; do
  [[ -n "${OWNER}" ]] || continue
  case "${OWNER}" in
    owner:human) OWNER_LIST+=("${OWNER}") ;;
    owner:joint) die 1 "${JOINT_MSG}。gh は呼んでいません。" ;;
    *) die 1 "未知の owner ラベル: ${OWNER}。gh は呼んでいません。" ;;
  esac
done <<<"${OWNERS}"

MILESTONE=$(jq -r --arg ms "${MILESTONE_ARG}" --arg has_ms "${HAVE_MILESTONE_ARG}" \
  'if $has_ms == "1" then $ms else (.milestone // "") end' "${SPEC_SNAP}") \
  || die 1 "milestone を読めません。"
N_CHILDREN=$(jq '.children | length' "${SPEC_SNAP}") || die 1 "children の件数を読めません。"

# ---- ロック（状態ファイルを読む前に取る）----
# 同じ状態ファイルで 2 本が並行に動くと、両方が「未作成」と読んで同じ要素を二重に作る。mkdir は既存なら失敗する
# 原子的な操作なので、状態ファイルの隣のディレクトリをロックにする（macOS に flock は無い）
if mkdir "${LOCK_DIR}" 2>/dev/null; then
  LOCK_HELD=1
  printf 'pid=%s\n' "$$" >"${LOCK_DIR}/owner" 2>/dev/null || true
elif [[ -e "${LOCK_DIR}" || -L "${LOCK_DIR}" ]]; then
  die 1 "ロック ${LOCK_DIR} が既にあります。別の実行中か、異常終了の残り。中身を確かめて消す（owner に書いた pid の実行が動いていなければ、ロックを消してから再実行する）。gh は呼んでいません。"
else
  die 1 "ロック ${LOCK_DIR} を作れません（ディレクトリに書けない等）。gh は呼んでいません。"
fi

# ---- 状態ファイルの照合（食い違いは gh を呼ぶ前に止める。リポジトリの照合は確定後に行う）----
IFS= read -r -d '' JQ_STATE <<'JQ' || true
$sp[0] as $s
| if ($st | length) == 0 then []
  else ($st[0] | if type == "object" and .v == 3 and .root == $root and .phase == $phase and (.repo | type) == "string"
      and (keys == ["milestone", "phase", "repo", "root", "v"]) then []
    else ["ヘッダが今回の --root \($root) / --phase \($phase) と一致しない、または形式（v3）が違う（別のツリー・Phase の状態ファイル、依存を添字で書いていた旧形式）"] end)
    + ($st[0] | if type == "object" and has("milestone") and .milestone != $milestone
      then ["ヘッダの milestone \(.milestone | tojson) が今回の milestone \($milestone | tojson) と違う（作成済みの issue と milestone が混在する）"] else [] end)
    + ([$st[1:][] | select(type != "object" or (.key | type) != "string"
        or ((.key | test("^(phase|c(0|[1-9][0-9]*)(\\.s(0|[1-9][0-9]*))?)$")) | not)
        or ((.number | type) != "number") or ((.number | tostring | test("^[1-9][0-9]*$")) | not)
        or ((.created | type) != "boolean"))
      | "解析できない行: \(tojson)"])
    + ([$st[1:][] | select(type == "object" and (.key | type) == "string" and .key != "phase" and .created == false)
      | "\(.key): created:false は phase 行（既存の Phase 親の採用）だけに許す。子・sub の行は作成の記録（created:true と spec・subs）にする（spec との内容比較と実物の照合を素通りさせないため）"])
    + ([$st[1:][] | select(type == "object") | .key] | group_by(.) | map(select(length > 1) | "同じキーが複数ある: \(.[0])"))
    + ([$st[1:][] | select(type == "object" and (.key | type) == "string" and (.number | type) == "number")]
      | group_by(.number) | map(select((map(.key) | unique | length) > 1)
        | "別の要素に同じ番号 #\(.[0].number) が記録されている: \(map(.key) | unique | join("・"))（番号の打ち間違い。1 つの issue は 1 つの要素にだけ記録する）"))
    + ([$st[1:][] | select(type == "object" and .number == $root) | "\(.key) の番号 #\(.number) はルートと同じ"])
    + ([$st[1:][] | select(type == "object" and (.key | type) == "string" and (.key | test("^c[0-9]+(\\.s[0-9]+)?$")))
      | . as $e | ($e.key | capture("^c(?<i>[0-9]+)(\\.s(?<j>[0-9]+))?$")) as $c
      | if ($c.i | tonumber) >= ($s.children | length)
        or ($c.j != null and ($c.j | tonumber) >= ($s.children[$c.i | tonumber] | arr("subs") | length))
        then "spec に無い要素の記録: \($e.key) → #\($e.number)（要素数が減った）"
        elif $e.created and ($e.spec != ($s | elem($e.key))) then "作成済みの \($e.key)（#\($e.number)）の内容が spec と違う（並べ替え・書き換え）"
        elif $e.created and $c.j == null and ($e.subs != ($s | nsubs($e.key)))
        then "作成済みの \($e.key)（#\($e.number)）の sub の件数が記録（\($e.subs | tojson)）と spec（\($s | nsubs($e.key))）で違う（作成済みの子に sub を足す・減らすことはできない）"
        else empty end])
    + ([$st[1:][] | select(type == "object" and .key == "phase" and .created == true)
      | if ($s | has("phase") | not) then "Phase 親 #\(.number) を新設した記録があるのに spec に phase が無い"
        elif .spec != ($s | elem("phase")) then "新設した Phase 親 #\(.number) の内容が spec の phase と違う"
        else empty end])
  end
JQ

STATE_EXISTS=0
if [[ -s "${STATE}" ]]; then
  STATE_EXISTS=1
  STATE_ERRORS=$(jq -rn --slurpfile st "${STATE}" --slurpfile sp "${SPEC_SNAP}" \
    --argjson root "${ROOT_NUMBER}" --arg phase "${PHASE}" --arg milestone "${MILESTONE}" \
    "${JQ_DEFS} ${JQ_STATE} | .[]" 2>/dev/null) \
    || die 1 "状態ファイルを解析できません（途中で切れた行がないか確認する）: ${STATE}"
  if [[ -n "${STATE_ERRORS}" ]]; then
    printf '%s\n' "${STATE_ERRORS}" | sed 's/^/状態ファイル: /' >&2
    die 1 "状態ファイルが spec・引数と食い違います（上の一覧）。gh は呼んでいません。"
  fi
fi

# ---- 送信中のバッチの記録（<状態ファイル>.inflight）の検査（gh を呼ぶ前）----
# バッチを送る直前に書き、全件を記録したら消す。応答を得られなかった・rate limit を受けた要素のキーが残り、再実行が
# 送り直す前に実物と照合する。状態ファイルの形式は変えない（番号の無い行は状態ファイルの解析・SKILL.md の検証が拒否する）。
# 利用者専用・シンボリックリンク不可。形式が違えば照合に使わず止める（他のツリー・Phase のものを使わない）
INFLIGHT_FLOOR=0
INFLIGHT_SENT=0
INFLIGHT_KEYS=''
INFLIGHT_EXISTS=0
IFS= read -r -d '' JQ_INFLIGHT <<'JQ' || true
$sp[0] as $s
| if type != "object" or (keys != ["elems", "floor", "keys", "phase", "repo", "root", "sent_at", "v"]) then ["形式が違う"]
  else (if .v != 1 then ["v が 1 ではない"] else [] end)
    + (if .root != $root or .phase != $phase then ["root・phase が今回の --root \($root) / --phase \($phase) と一致しない（別のツリー・Phase のもの）"] else [] end)
    + (if (.repo | type) != "string" then ["repo が文字列でない"] else [] end)
    + (if (.keys | type) == "array" and (.elems | type) == "object" and ((.elems | keys) == (.keys | sort)) then [] else ["elems が keys の要素ごとの送信時の spec でない"] end)
    + (if (.floor | type) != "number" or (.floor | tostring | test("^(0|[1-9][0-9]*)$") | not) then ["floor が 0 以上の整数でない"] else [] end)
    + (if (.sent_at | type) != "number" or (.sent_at | tostring | test("^[1-9][0-9]*$") | not) then ["sent_at が整数でない"] else [] end)
    + (if (.keys | type) != "array" or (.keys | length) == 0 or (.keys | length) > 100 or ((.keys | unique | length) != (.keys | length))
        then ["keys が 1 件以上の重複の無い配列でない"]
      else [.keys[] | select((type != "string") or ((test("^(phase|c(0|[1-9][0-9]*)(\\.s(0|[1-9][0-9]*))?)$")) | not))
          | "keys に不正な値: \(tojson)"]
        + [.keys[] | select(type == "string" and test("^(phase|c(0|[1-9][0-9]*)(\\.s(0|[1-9][0-9]*))?)$"))
          | . as $k | ($k | capture("^c(?<i>[0-9]+)(\\.s(?<j>[0-9]+))?$")?) as $c
          | if $k == "phase" then (if ($s | has("phase")) then empty else "keys の phase が spec に無い" end)
            elif ($c.i | tonumber) >= ($s.children | length)
              or ($c.j != null and ($c.j | tonumber) >= ($s.children[$c.i | tonumber] | arr("subs") | length))
            then "keys の \($k) が spec に無い" else empty end] end) end
JQ
if [[ -L "${INFLIGHT}" ]]; then
  die 1 "送信中の記録にシンボリックリンクは使えません: ${INFLIGHT}。gh は呼んでいません。"
elif [[ -e "${INFLIGHT}" ]]; then
  [[ -f "${INFLIGHT}" ]] || die 1 "送信中の記録が通常のファイルではありません: ${INFLIGHT}。gh は呼んでいません。"
  [[ "${STATE_EXISTS}" == 1 ]] \
    || die 1 "送信中の記録 ${INFLIGHT} があるのに状態ファイル ${STATE} がありません（別のツリーの記録・状態ファイルの削除）。gh は呼んでいません。"
  chmod go-rwx "${INFLIGHT}" 2>/dev/null || die 1 "送信中の記録のグループ・他者の権限を外せません: ${INFLIGHT}"
  INFLIGHT_ERRORS=$(jq -n --slurpfile sp "${SPEC_SNAP}" --slurpfile iv "${INFLIGHT}" --argjson root "${ROOT_NUMBER}" --arg phase "${PHASE}" \
    "${JQ_DEFS} \$iv[0] | ${JQ_INFLIGHT} | .[]" 2>/dev/null) \
    || die 1 "送信中の記録を解析できません: ${INFLIGHT}。内容を確かめ、不要（作られていない）と分かっているときだけ消して再実行する。gh は呼んでいません。"
  if [[ -n "${INFLIGHT_ERRORS}" ]]; then
    printf '%s\n' "${INFLIGHT_ERRORS}" | sed 's/^/送信中の記録: /' >&2
    die 1 "送信中の記録 ${INFLIGHT} が spec・引数と食い違います（上の一覧）。gh は呼んでいません。"
  fi
  INFLIGHT_EXISTS=1
fi

# ---- 対象リポジトリの確定（最初の gh 呼び出し）----
# 以降の gh はすべてこの値を明示して呼ぶ。実行の途中や再実行の間に、カレントディレクトリや GH_REPO の解決が
# 変わっても別のリポジトリへ書き込まない。値は gh の応答（非信頼）なので、パスと引数へ入れる前に形式を確かめる
# （owner の _ は Enterprise Managed Users の login〔name_shortcode〕のため許す）
REPO_JSON=$(gh repo view --json nameWithOwner,url) \
  || die 3 "対象リポジトリを決められません（gh repo view が失敗）。書き込みは行っていません。"
REPO=$(printf '%s' "${REPO_JSON}" | jq -r '
  (.nameWithOwner // "") as $s
  | ([.url | strings | capture("^https://(?<h>[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?)/(?<s>[^/]+/[^/]+)$")] | .[0]) as $c
  | if ($s | type) == "string" and ($s | test("^[A-Za-z0-9]([A-Za-z0-9_-]{0,62}[A-Za-z0-9])?/[A-Za-z0-9._-]{1,100}$"))
      and ($s | test("/\\.{1,2}$") | not) and $c != null and (($c.s | ascii_downcase) == ($s | ascii_downcase))
    then "\($c.h)/\($s)" else "" end' 2>/dev/null) || REPO=''
[[ "${REPO}" =~ ^[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ ]] \
  || die 3 "gh repo view の応答から対象リポジトリ（host/owner/repo）を読めません。書き込みは行っていません。"
if [[ -n "${REPO_ARG}" ]]; then
  jq -en --arg a "${REPO_ARG}" --arg b "${REPO}" '($a | ascii_downcase) == ($b | ascii_downcase)' >/dev/null \
    || die 1 "--repo ${REPO_ARG}（Step 0 で確定したリポジトリ）と、この checkout・GH_REPO の解決先 ${REPO} が違います。書き込みは行っていません。別のリポジトリへ起票しないよう、確定したリポジトリの checkout で実行し直す。"
fi
REPO_HOST="${REPO%%/*}"
REPO_SLUG="${REPO#*/}"
echo "対象リポジトリ: ${REPO}"
if [[ "${STATE_EXISTS}" == 1 ]]; then
  STATE_REPO=$(jq -rs '.[0].repo' "${STATE}") || die 1 "状態ファイルのリポジトリを読めません: ${STATE}"
  # GitHub の owner・repo 名は大文字小文字を区別しない
  jq -en --arg a "${STATE_REPO}" --arg b "${REPO}" '($a | ascii_downcase) == ($b | ascii_downcase)' >/dev/null \
    || die 1 "状態ファイルは ${STATE_REPO} のもので、今回の対象リポジトリ ${REPO} と違います（別の checkout・GH_REPO の変更等）。書き込みは行っていません。状態ファイルのリポジトリで実行し直す。"
fi

if [[ "${INFLIGHT_EXISTS}" == 1 ]]; then
  IFS=$'\t' read -r IF_REPO INFLIGHT_FLOOR INFLIGHT_SENT INFLIGHT_KEYS < <(jq -r '[.repo, .floor, .sent_at, (.keys | join(" "))] | @tsv' "${INFLIGHT}") \
    || die 1 "送信中の記録を読めません: ${INFLIGHT}"
  jq -en --arg a "${IF_REPO}" --arg b "${REPO}" '($a | ascii_downcase) == ($b | ascii_downcase)' >/dev/null \
    || die 1 "送信中の記録 ${INFLIGHT} は ${IF_REPO} のもので、今回の対象リポジトリ ${REPO} と違います。書き込みは行っていません。"
fi

# 状態ファイルから key の番号を引く。無ければ空文字
state_num() {
  [[ "${STATE_EXISTS}" == 1 ]] || return 0
  jq -rs --arg k "$1" '[.[1:][] | select(.key == $k) | .number][0] // empty' "${STATE}"
}

# key の記録の行（1 行の JSON）を出す。番号が分からない失敗の案内では number に 0 を入れる
# （状態ファイルの照合が正整数でない番号を拒否するので、置き換え忘れのまま足しても再実行が止まる）
state_line() {
  local key="$1" number="$2" created="$3"
  jq -c --arg k "${key}" --argjson n "${number}" --argjson c "${created}" \
    "${JQ_DEFS} {key: \$k, number: \$n, created: \$c} + (if \$c then {spec: elem(\$k)} else {} end)
      + (if \$c and (\$k | test(\"^c[0-9]+\$\")) then {subs: nsubs(\$k)} else {} end)" \
    "${SPEC_SNAP}"
}

# key の要素（状態ファイルの行の spec・subs）を今の spec から 1 行の JSON で出す。送信中の記録の elems と、再開時の照合で使う
elem_snapshot() {
  jq -c --arg k "$1" "${JQ_DEFS} {spec: elem(\$k)} + (if (\$k | test(\"^c[0-9]+\$\")) then {subs: nsubs(\$k)} else {} end)" "${SPEC_SNAP}"
}

# 既存の Phase 親の採用を状態ファイルへ 1 件追記する。行を先に組み立ててから書く（組み立ての失敗と書き込みの失敗を
# 分ける）。既存の issue なので、書けなければ exit 3 で止め、直し方を stderr に出す（再実行で作り直されない）
state_add() {
  local key="$1" number="$2" created="$3" line
  line=$(state_line "${key}" "${number}" "${created}") \
    || die 3 "状態ファイルへ記録する ${key} → #${number} の行を組み立てられません（jq の異常終了。状態ファイルは変えていない）。"
  printf '%s\n' "${line}" >>"${STATE}" \
    || die 3 "状態ファイル ${STATE} へ ${key} → #${number}（既存の issue の採用）を追記できません。書けない原因を直し、末尾に書きかけの行（最後の改行より後ろ）があれば消してから再実行する（既存の issue なので作り直されない）。"
  STATE_EXISTS=1
}

# 番号が分からない失敗（作成の失敗・作成の応答から番号を取り出せない・作成中の中断）の報告。作られていることがあるので、
# 実物を確かめて記録する手順と、記録する行（番号は 0）を stderr に出す。$2 は 1 行目（エラー・中断の内容）。
# $3 が lost（応答を得られなかった）のときは、再実行が照合することも案内する。
# $3 が stale（送信時と今の spec が違う）のときは 1 行目だけを出す。この経路は走査も再送もしないので、再実行が照合・送り直すという案内や、
# 何も足さずに再実行する案内は当てはまらない（同じ失敗を繰り返すか、送信中の記録を消して二重に作る）
report_unknown_number() {
  local key="$1" why="$2" kind="${3:-}" line
  if [[ "${kind}" == stale ]]; then
    printf '%s\n' "${why}" >&2
    return 0
  fi
  line=$(state_line "${key}" 0 true) || line=''
  {
    echo "${why}"
    if [[ "${kind}" == lost ]]; then
      echo "何も足さずに同じ spec と状態ファイルで再実行すると、${INFLIGHT} に残した要素を、送る前に起票マーカーと題名で照合する（作られていれば記録し、未作成のものだけを送る。判断できなければ送らずに止まる）。"
      echo "手で記録する場合の手順:"
    fi
    echo "復旧: ${REPO} で ${key} の issue が作られたかを確かめる（直近に作られた issue を一覧し、題名を spec の ${key} と目で比べる。どこにも紐付いていない）。"
    echo "  作られていれば、状態ファイル ${STATE} の末尾に次の 1 行を足し、\"number\":0 をその issue の番号に置き換えてから、同じ spec と状態ファイルで再実行する（題名・本文を含むので、シェルへ埋め込まずファイルの編集で足す）。"
    echo "  作られていなければ、何も足さずに再実行する（0 のまま足すと、再実行が解析できない行として止まる）:"
    if [[ -n "${line}" ]]; then printf '%s\n' "${line}"; else echo "  （記録する行を組み立てられなかった。作られていれば閉じてから再実行する）"; fi
  } >&2
}

# 送信中のバッチの記録（${INFLIGHT}）を引数のキーで書き直す（送る直前・応答の処理後）。一時ファイルへ書いて mv で置き換える。
# floor は送る前に読んだ最新の issue 番号、sent_at は送った時刻。die は使わない（on_signal からも呼ぶ）。失敗は 1
inflight_write() {
  local keys_json elems_json tmp k snap
  keys_json=$(printf '%s\n' "$@" | jq -R . | jq -sc .) || return 1
  # 送った時点の要素（spec の本体と sub の件数）を保存する。再開時の照合が、今の spec ではなくこれと比べて、
  # 再開前に spec を変えた場合に古い issue を新しい spec で作成済みと記録しない
  elems_json='{}'
  for k in "$@"; do
    snap=$(elem_snapshot "${k}") || return 1
    elems_json=$(jq -cn --argjson e "${elems_json}" --arg k "${k}" --argjson s "${snap}" '$e + {($k): $s}') || return 1
  done
  tmp=$(mktemp "${INFLIGHT}.XXXXXX") || return 1
  INFLIGHT_TMP="${tmp}"
  if jq -cn --arg repo "${REPO}" --argjson root "${ROOT_NUMBER}" --arg phase "${PHASE}" --argjson floor "${INFLIGHT_FLOOR}" \
    --argjson sent "${INFLIGHT_SENT}" --argjson keys "${keys_json}" --argjson elems "${elems_json}" \
    '{v: 1, repo: $repo, root: $root, phase: $phase, floor: $floor, sent_at: $sent, keys: $keys, elems: $elems}' >"${tmp}" && mv -f "${tmp}" "${INFLIGHT}"; then
    INFLIGHT_TMP=''
    return 0
  fi
  rm -f "${tmp}"
  INFLIGHT_TMP=''
  return 1
}

# 応答（OUT_FILE。gh api -i の出力: 状態行・ヘッダ・空行・本文。-i が無ければ本文だけ）の解釈。rlreq は要求全体の secondary rate limit
# （429、または 403 で retry-after・x-ratelimit-remaining: 0・message の rate limit）。形が分からない応答は rate limit とみなさない
# shellcheck disable=SC2016  # jq の $ 変数
RESP_JQ='
def resp: . as $s
  | (if ($s | test("\\AHTTP/")) then ([$s | match("\\r?\\n\\r?\\n")] | .[0]) as $m
      | (if $m == null then {head: $s, body: ""} else {head: $s[:$m.offset], body: $s[$m.offset + $m.length:]} end)
    else {head: "", body: $s} end) as $p
  | ($p.head | split("\n") | map(sub("\\r$"; ""))) as $ls
  | {st: ((($ls[0] // "") | capture("^HTTP/[0-9.]+ (?<c>[0-9]{3})")? | .c | tonumber) // null),
      h: (reduce ($ls[1:][] | capture("^(?<k>[^:]+):[ \\t]*(?<v>.*)$")?) as $x ({}; .[($x.k | ascii_downcase)] = ($x.v | sub("[ \\t]+$"; "")))),
      body: $p.body};
def rlreq: (.body | fromjson? // null) as $b
  | (if ($b | type) == "object" and (($b.message | type) == "string") then $b.message else "" end) as $m
  | .st == 429 or (.st == 403 and (.h["retry-after"] != null or .h["x-ratelimit-remaining"] == "0" or ($m | test("rate limit"; "i"))));
'

# バッチの応答（OUT_FILE）を alias ごとに解釈し、CUR_KEYS の並びに 1 行ずつ出す:
#   ok <番号> / rl（rate limit。alias の type RATE_LIMITED は path の無いものを番号の無い全 alias に適用）/ err <文言> /
#   unknown（data はあるが issue も errors も無い。settle_batch は lost と同じく照合へ回す）/ lost（data のオブジェクトが無い・JSON でない・行数が合わない = 応答を得られていない）
# 終了コードでは捨てない（部分的な errors でも gh は data を出したまま非ゼロで終わる想定。実物は未検証）
batch_results() {
  local cnt="$1" res i
  if res=$(jq -Rrs --argjson cnt "${cnt}" "${RESP_JQ}"'
      resp as $R | ($R.body | fromjson? // null) as $r
      | if ($R | rlreq) then range(0; $cnt) | "rl"
        elif ($r | type) != "object" then empty
        else (if ($r.errors | type) == "array" then [$r.errors[] | select(type == "object")] else [] end) as $es
          | range(0; $cnt) as $i | "i\($i)" as $a
          | (if ($r.data | type) == "object" then $r.data[$a] else null end) as $d
          | (if ($d | type) == "object" and (($d.issue | type) == "object") then $d.issue.number else null end) as $num
          | if ($num | type) == "number" and $num >= 1 and $num == ($num | floor) then "ok \($num | floor)"
            elif any($es[]; .type == "RATE_LIMITED" and (((.path | type) == "array" and (.path | length) > 0 and .path[0] == $a) or ((.path | type) != "array") or ((.path | length) == 0))) then "rl"
            else ([$es[] | select((.path | type) == "array" and .path[0] == $a) | (.message // "") | tostring][0]) as $e
              | if $e != null then "err \($e | gsub("[[:cntrl:]]"; " ") | .[0:200])"
                elif ($r.data | type) == "object" then "unknown" else "lost" end end
        end' "${OUT_FILE}" 2>/dev/null) && [[ -n "${res}" && "$(printf '%s\n' "${res}" | grep -c '')" == "${cnt}" ]]; then
    # res が空（応答が JSON でない・本文が無い）のとき、printf が足す改行 1 行を grep が 1 行と数えるので、1 件のバッチでは
    # 行数が合って見える。空は行数の照合へ進めず、下の lost へ倒す
    printf '%s\n' "${res}"
  else
    for ((i = 0; i < cnt; i++)); do echo lost; done
  fi
}

# rate limit の待ち秒数。retry-after → x-ratelimit-remaining: 0 のときの reset までの秒数（最低 1）→ 60 秒から倍々。
# 値は整数の形を確かめてから使い、不正なら無いものとして扱う。$1 は何回目の待ちか
rl_wait_seconds() {
  local attempt="$1" ra='' rem='' reset='' w now
  IFS='|' read -r ra rem reset < <(jq -Rrs "${RESP_JQ}"'resp | .h as $h
    | [($h["retry-after"] // "" | if test("^[0-9]{1,5}$") then . else "" end),
        ($h["x-ratelimit-remaining"] // "" | if . == "0" then . else "" end),
        ($h["x-ratelimit-reset"] // "" | if test("^[0-9]{1,12}$") then . else "" end)] | join("|")' "${OUT_FILE}" 2>/dev/null) || true
  if [[ -n "${ra}" ]]; then
    w=$((10#${ra}))
  elif [[ "${rem}" == 0 && -n "${reset}" ]]; then
    now=$(date +%s)
    w=$((10#${reset} - now + 1))
  else
    w=$((60 * (1 << (attempt - 1))))
  fi
  [[ "${w}" -ge 1 ]] || w=1
  echo "${w}"
}

# 中断できる待ち。sleep を背景で動かして wait で待つので、捕捉したシグナルで wait がすぐ戻り、trap（on_signal）が動く
wait_sleep() {
  sleep "$1" &
  SLEEP_PID=$!
  wait "${SLEEP_PID}"
  SLEEP_PID=''
}

# 書き込みを送る直前に「間隔 × そのリクエストの書き込み件数 $1」秒待つ。前の書き込みの時刻は追わず、毎回待つので、
# 任意の T 秒の窓に入る書き込みは高々 T / 間隔 + 1 リクエスト分（最大 10 件）になり、既定の 1 秒なら毎分 70 件以下で
# 毎分 80 件の内側に収まる（毎時 500 件は件数の上限で、待ちでは守れない）。読み取りの前には置かない。
# 間隔 0 は待たない。rate limit の待ちの回数・合計（RATE_RETRY_MAX・RATE_WAIT_TOTAL_MAX）には数えない
write_gap() {
  [[ "${WRITE_INTERVAL}" -gt 0 ]] || return 0
  wait_sleep "$((WRITE_INTERVAL * $1))"
}

# 照合の前に、直近の送信（INFLIGHT_SENT）から RECONCILE_GRACE 秒たつまで待つ（作成が一覧へ反映されるまでの間を見込む）
wait_for_grace() {
  local rest=$((RECONCILE_GRACE - ($(date +%s) - INFLIGHT_SENT)))
  [[ "${rest}" -le "${RECONCILE_GRACE}" ]] || rest="${RECONCILE_GRACE}"
  if [[ "${rest}" -gt 0 ]]; then
    echo "送信から ${RECONCILE_GRACE} 秒たつまで ${rest} 秒待ってから照合する。"
    wait_sleep "${rest}"
  fi
}

# 送信したバッチ（CUR_KEYS）の応答を alias ごとに状態ファイルへ記録する（番号のある要素はすぐ記録し、無い要素は報告だけ）。
# 全件を記録できたら 0。rate limit の要素は SETTLE_RL_KEYS に集め（報告せず、待って照合する）、それ以外の未確定があれば SETTLE_BAD=1。
# lost・unknown（alias が null で errors が無い）・rate limit・追記に失敗した要素は ${INFLIGHT} に残し（無ければ消す）、再実行が照合する。alias の errors は残さない。
# $1 は報告の接頭辞。die は使わない（on_signal からも呼ぶので終了コードを置き換えない）
settle_batch() {
  local why="$1" cnt i key res kind rest line append_ok=1 bad=0 res_line keep=''
  local -a keys results ukeys unums ulines keepa
  read -r -a keys <<<"${CUR_KEYS}"
  cnt=${#keys[@]}
  SETTLE_RL_KEYS=''
  results=()
  while IFS= read -r res_line; do results+=("${res_line}"); done < <(batch_results "${cnt}")
  ukeys=()
  unums=()
  ulines=()
  for ((i = 0; i < cnt; i++)); do
    key="${keys[$i]}"
    res="${results[$i]-unknown}"
    kind="${res%% *}"
    rest="${res#* }"
    [[ -n "$(state_num "${key}" 2>/dev/null)" ]] && continue
    case "${kind}" in
      ok)
        line=$(state_line "${key}" "${rest}" true) || line=''
        if [[ "${append_ok}" == 1 && -n "${line}" ]] && printf '%s\n' "${line}" >>"${STATE}"; then
          STATE_EXISTS=1
          echo "作成: ${key} → #${rest}"
        else
          [[ -n "${line}" ]] && append_ok=0
          bad=1
          ukeys+=("${key}")
          unums+=("${rest}")
          ulines+=("${line}")
          keep="${keep} ${key}"
        fi
        ;;
      rl)
        SETTLE_RL_KEYS="${SETTLE_RL_KEYS} ${key}"
        keep="${keep} ${key}"
        ;;
      err)
        bad=1
        printf 'GitHub の応答（%s）: %s\n' "${key}" "${rest}" >&2
        report_unknown_number "${key}" "${why}${key} の issue 作成が失敗しました（GitHub の応答の errors）。失敗の応答でも作られていることがある。"
        ;;
      *)
        bad=1
        keep="${keep} ${key}"
        report_unknown_number "${key}" "${why}${key} の issue 番号を作成の応答から取り出せません。作られたかは分からない。" lost
        ;;
    esac
  done
  SETTLE_RL_KEYS="${SETTLE_RL_KEYS# }"
  SETTLE_BAD="${bad}"
  if [[ ${#ukeys[@]} -gt 0 ]]; then
    {
      for ((i = 0; i < ${#ukeys[@]}; i++)); do
        echo "${why}状態ファイル ${STATE} へ ${ukeys[$i]} → #${unums[$i]} を追記できません。#${unums[$i]} は作成済みで記録されていない（このまま再実行すると二重に作る）。"
      done
      echo "復旧: 書けない原因（権限・空き容量等）を直し、状態ファイルの末尾に書きかけの行（最後の改行より後ろ）があれば消してから、次の ${#ukeys[@]} 行を末尾に足して同じ spec と状態ファイルで再実行する（題名・本文を含むので、シェルへ埋め込まずファイルの編集で足す）:"
      for ((i = 0; i < ${#ukeys[@]}; i++)); do
        if [[ -n "${ulines[$i]}" ]]; then printf '%s\n' "${ulines[$i]}"; else echo "  （${ukeys[$i]} の行を組み立てられなかった。#${unums[$i]} を閉じてから再実行する）"; fi
      done
    } >&2
  fi
  if [[ -z "${keep}" ]]; then
    rm -f "${INFLIGHT}"
  else
    read -r -a keepa <<<"${keep}"
    inflight_write "${keepa[@]}" || echo "警告: 送信中の記録 ${INFLIGHT} を書き直せません。再実行が照合できないので、上の手順で記録する。" >&2
  fi
  [[ "${bad}" == 0 && -z "${SETTLE_RL_KEYS}" ]]
}

# 記録（key → 番号 $2）の実物が spec と合うかを読んで理由を出す（合えば空）。$3 は {キー: 番号}（本文の前提の期待値用）。
# 読めなければ 3、解析できなければ 4（理由は出さない）。状態ファイルの番号の照合と、照合で採用する候補の検証が同じ判定を使う
record_why() {
  local json
  json=$(get_issue "$2" </dev/null) || return 3
  printf '%s' "${json}" | jq -r --arg k "$1" --arg slug "${REPO_SLUG}" --arg phase "${PHASE}" --argjson m "$3" --slurpfile sp "${SPEC_SNAP}" "${JQ_DEFS}"'
      def trim: sub("^[ \t\r\n]+"; "") | sub("[ \t\r\n]+$"; "");
      ($sp[0] | elem($k).title) as $want
      | ([.labels[]? | (.name // "") | ascii_downcase]) as $ls
      | ($sp[0] | if $k == "phase" then [] else (elem($k).owner | if . == "" then [] else [ascii_downcase] end) end) as $wantowner
      | ($sp[0] | try expdeps($k; $m) catch null) as $wantdeps
      | if type != "object" then "issue として読めない"
        elif has("pull_request") then "PR である"
        elif ((.repository_url // "") | ascii_downcase | endswith("/repos/" + ($slug | ascii_downcase)) | not)
        then "対象リポジトリの issue ではない（\(.repository_url // "repository_url が無い")）"
        elif .state != "open" and ($k == "phase" or $wantowner != ["owner:human"] or .state != "closed")
        then "open ではない（\(.state // "不明")。closed を許すのは owner:human の child・sub だけ。それ以外は開き直す）"
        elif ((.title // "") | trim) != ($want | trim) then "題名が spec と違う（実物: \((.title // "") | tojson)・spec: \($want | tojson)）"
        elif any($ls[]; . == "phase:" + $phase) | not then "phase:\($phase) ラベルが無い（実物のラベル: \($ls | tojson)）"
        elif $k != "phase" and ([$ls[] | select(startswith("owner:"))] | sort) != $wantowner
        then "owner ラベルが spec と違う（実物: \([$ls[] | select(startswith("owner:"))] | sort | tojson)・spec: \($wantowner | tojson)）"
        elif $k != "phase" and $wantdeps == null then "本文の前提の期待値を作れない（depends_on の参照先が状態ファイルに記録されていない）"
        elif $k != "phase" and (((.body // "") | scanbody | .deps) != ($wantdeps | sort))
        then "本文の ## 前提 の依存が spec と違う（実物: \((.body // "") | scanbody | .deps | tojson)・期待: \($wantdeps | sort | tojson)）"
        else "" end' 2>/dev/null || return 4
}

# 応答を得られなかった・rate limit を受けた要素（引数のキー）が作られているかを、floor（INFLIGHT_FLOOR）より新しい issue の走査で照合する。
# 走査の前に、各要素の送信時の spec（${INFLIGHT} の elems）が今の spec と同じかを確かめ、違う要素は走査も記録も再送もせず止まる（題名が変わると候補から消えて再起票するため）。同じ要素は照合を続ける。
# 候補は本文 1 行目が起票マーカー（root・phase・key）と一致する issue（題名は採用時の実物の検証が spec と照らす）。一覧の null の要素（削除・アクセス不能な issue）は除いて走査を続ける。
# 0 件は未作成（RECON_PENDING）、1 件（別のキーで記録済みでない）は状態ファイルへ記録、それ以外（複数・走査の上限・取得の失敗・応答の崩れ）は
# 判断できないとして案内を出し 1 を返す（記録できた分は記録済み）。die は使わない。query は固定で、値は variables で渡す
# shellcheck disable=SC2016  # GraphQL の $ 変数
SCAN_QUERY='query($login:String!,$name:String!,$after:String){repository(owner:$login,name:$name){nameWithOwner issues(first:50,after:$after,states:[OPEN,CLOSED],orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{number title body}}}}'
SCAN_PAGES_MAX=10
RECON_PENDING=''
reconcile_keys() {
  local keys_json page=0 after='' out line a b cands='' why='' k nums n ck cn taken unknown=0 done_scan=0 cur saved adopt_why mnum okk=''
  RECON_PENDING=''
  for k in "$@"; do
    cur=$(elem_snapshot "${k}" 2>/dev/null) || cur=''
    saved=$(jq -c --arg k "${k}" '.elems[$k] // empty' "${INFLIGHT}" 2>/dev/null) || saved=''
    if [[ -z "${cur}" || -z "${saved}" || "${cur}" != "${saved}" ]]; then
      unknown=1
      report_unknown_number "${k}" "照合: 送信時の ${k} の要素（題名・本文・sub の件数）が今の spec と違う（送ってから spec を変えた）。送った issue を今の spec で作成済みと記録できず、題名の変更で候補から外れて二重に作りかねないので、この要素は走査も再送もしません。spec を送信時のものに戻してから再実行する（同じバッチの他の要素は、送信時と同じなら照合して記録する）。" stale
    else
      okk="${okk} ${k}"
    fi
  done
  [[ -n "${okk}" ]] || return 1
  # 違う要素だけを外し、送信時と同じ要素は照合を続ける（作成済みは記録し、未作成は spec を戻した再実行で送る）
  # shellcheck disable=SC2086  # キーは phase|cI|cI.sJ だけ（空白区切りを意図して分割する）
  set -- ${okk}
  keys_json=$(printf '%s\n' "$@" | jq -R . | jq -sc .) || { echo "照合する要素の一覧を組み立てられません。" >&2; return 1; }
  while [[ "${done_scan}" == 0 ]]; do
    page=$((page + 1))
    if [[ "${page}" -gt "${SCAN_PAGES_MAX}" ]]; then why="走査が上限（${SCAN_PAGES_MAX} ページ・$((SCAN_PAGES_MAX * 50)) 件）に届いても floor（#${INFLIGHT_FLOOR}）より新しい issue が尽きない"; break; fi
    jq -n --arg q "${SCAN_QUERY}" --arg login "${REPO_SLUG%%/*}" --arg name "${REPO_SLUG#*/}" --arg after "${after}" \
      '{query: $q, variables: ({login: $login, name: $name} + (if $after == "" then {} else {after: $after} end))}' >"${REQ_FILE}" \
      || { why='走査の要求を組み立てられない'; break; }
    : >"${SCAN_FILE}"
    gh api --hostname "${REPO_HOST}" graphql --method POST --input "${REQ_FILE}" >"${SCAN_FILE}" </dev/null \
      || { why='issue の一覧を取得できない（gh が失敗）'; break; }
    out=$(jq -r --arg slug "${REPO_SLUG}" --argjson floor "${INFLIGHT_FLOOR}" --argjson keys "${keys_json}" --argjson root "${ROOT_NUMBER}" \
      --arg phase "${PHASE}" '
      .data.repository as $r
      | if ($r | type) != "object" or (($r.nameWithOwner | type) != "string") or (($r.nameWithOwner | ascii_downcase) != ($slug | ascii_downcase))
          or (($r.issues | type) != "object") or (($r.issues.nodes | type) != "array") or (($r.issues.pageInfo | type) != "object")
          or ($r.issues.nodes | any(.[]; . != null and ((type != "object") or ((.number | type) != "number") or ((.title | type) != "string"))))
        then error("shape")
        else ($r.issues.nodes | map(select(. != null))) as $n
          | (($n[] | select(.number > $floor) | . as $i
              | (if ($i.body | type) == "string" then ($i.body | split("\n") | (.[0] // "") | sub("\r$"; "")) else "" end) as $l
              | $keys[] | . as $k
              | select($l == "<!-- create-issue-tree:node root=\($root) phase=\($phase) key=\($k) -->")
              | "M \($k) \($i.number)"),
            (if ($n | any(.[]; .number <= $floor)) or ($r.issues.pageInfo.hasNextPage != true) then "END"
              elif ($r.issues.pageInfo.endCursor | type) == "string" and ($r.issues.pageInfo.endCursor | test("^[A-Za-z0-9_=+/.:-]{1,200}$"))
              then "NEXT \($r.issues.pageInfo.endCursor)" else error("cursor") end))
        end' "${SCAN_FILE}" 2>/dev/null) || { why='issue の一覧の応答の形が崩れている（対象リポジトリと違う・必須の欄が無い等）'; break; }
    while IFS=' ' read -r line a b; do
      case "${line}" in
        M) cands="${cands}${a} ${b}"$'\n' ;;
        END) done_scan=1 ;;
        NEXT) after="${a}" ;;
      esac
    done <<<"${out}"
  done
  if [[ -n "${why}" ]]; then
    for k in "$@"; do
      report_unknown_number "${k}" "照合: ${k} の issue が作られたか判断できません（${why}）。送らずに止めます。" lost
    done
    echo "走査を尽くせず実物で未作成と確かめた場合は、${INFLIGHT} を消してから再実行する。" >&2
    return 1
  fi
  for k in "$@"; do
    nums=''
    n=0
    while IFS=' ' read -r ck cn; do
      if [[ -n "${ck}" && "${ck}" == "${k}" ]]; then
        nums="${nums} #${cn}"
        n=$((n + 1))
        a="${cn}"
      fi
    done <<<"${cands}"
    if [[ "${n}" == 0 ]]; then
      RECON_PENDING="${RECON_PENDING} ${k}"
    elif [[ "${n}" == 1 ]]; then
      # 採用する候補が実物の検証（題名・状態・ラベル・依存。起動時の状態ファイルの照合と同じ判定）に通るときだけ記録する。
      # 待っている間・再開の前に実物が変わっていれば、古い issue を作成済みと記録しない（送信時の spec との一致は走査の前に確認済み）
      adopt_why=''
      mnum=$(jq -cs '[.[1:][] | {(.key): .number}] | add // {}' "${STATE}" 2>/dev/null) || mnum=''
      if [[ -z "${mnum}" ]]; then
        adopt_why='状態ファイルの記録を読めない'
      else
        adopt_why=$(record_why "${k}" "${a}" "${mnum}" </dev/null) || adopt_why="候補 #${a} を実物として読めない（取得・解析の失敗）"
      fi
      taken=$(jq -rs --argjson n "${a}" '[.[1:][] | select(.number == $n)] | length' "${STATE}" 2>/dev/null) || taken=1
      line=$(state_line "${k}" "${a}" true) || line=''
      if [[ -n "${adopt_why}" ]]; then
        unknown=1
        report_unknown_number "${k}" "照合: ${k} の候補 #${a} を作成済みと記録できません（${adopt_why}）。送らずに止めます。候補が実際に ${k} の issue なら、実物を spec に合わせる（開き直す・ラベル・前提を戻す）か spec を送信時のものに戻してから再実行する。"
      elif [[ "${taken}" == 0 && -n "${line}" ]] && printf '%s\n' "${line}" >>"${STATE}"; then
        STATE_EXISTS=1
        echo "照合: ${k} → #${a}（前回の送信で作成済みと確認し、記録した）"
      else
        unknown=1
        report_unknown_number "${k}" "照合: ${k} の候補 #${a} を記録できません（別の要素に記録済みの番号・状態ファイルへ追記できない等）。送らずに止めます。"
      fi
    else
      unknown=1
      report_unknown_number "${k}" "照合: ${k} の候補が複数あります（${nums# }）。どれが正しいか判断できないので送らずに止めます。正しい番号を 1 つ記録し、他は閉じる。"
    fi
  done
  RECON_PENDING="${RECON_PENDING# }"
  [[ "${unknown}" == 0 ]]
}

# 対象リポジトリの issue を読む（$1 = 番号）
get_issue() {
  gh api --hostname "${REPO_HOST}" "repos/${REPO_SLUG}/issues/$1"
}

# 指定 issue の sub-issues（対象リポジトリの issue だけ・JSON 配列）の取得は tree-lib.sh の list_subs に任せる
# （$1 = 番号。ホストと owner/repo は確定した値を渡す）。repository_url が無い・形式が違う要素や、単一の配列でない
# ページは取得の失敗（非ゼロ）になり、呼び出し側が書き込みの前に exit 3 で止める。

# ---- 前回の送信中のバッチの照合（送り直す前。ルート・状態ファイルの番号の実物との照合より前）----
# 前回、応答を得られなかった・rate limit を受けたまま止まった要素が作られているかを実物で確かめ、作られていれば状態ファイルへ
# 記録する（この後の「状態ファイルの番号の実物との照合」が題名・ラベル・前提を確かめ直す）。未作成と確かめた要素は
# create_all が送る。判断できなければ送らずに止まる。実物の GitHub への書き込みは行わない
if [[ "${INFLIGHT_EXISTS}" == 1 ]]; then
  RECON_KEYS=''
  for K in ${INFLIGHT_KEYS}; do
    [[ -n "$(state_num "${K}")" ]] || RECON_KEYS="${RECON_KEYS} ${K}"
  done
  if [[ -z "${RECON_KEYS}" ]]; then
    rm -f "${INFLIGHT}"
    echo "送信中の記録の要素はすべて状態ファイルに記録済み。記録を消した。"
  else
    # 作成が応答の後に反映される間（受け取った直後の一覧にまだ出ない）を見込み、送ってから RECONCILE_GRACE 秒は待つ
    wait_for_grace
    echo "前回の送信中の要素（${RECON_KEYS# }）が作られているかを照合する。"
    # shellcheck disable=SC2086  # キーは phase|cI|cI.sJ だけ（空白区切りを意図して分割する）
    if reconcile_keys ${RECON_KEYS}; then
      rm -f "${INFLIGHT}"
    else
      exit 3
    fi
  fi
fi

# ---- ルートの確認（最初の書き込みより前）----
# SKILL.md Step 2.5 も確かめるが、Step 5 だけを直接（再）実行した場合に備えてここでも確かめる。issues API は PR も返すので
# pull_request の有無で区別する（PR を親にした sub-issue のツリーは implement-issue-tree が辿らない）
ROOT_JSON=$(get_issue "${ROOT_NUMBER}") \
  || die 3 "ルート #${ROOT_NUMBER} を読めません。書き込みは行っていません。"
# repository_url を対象リポジトリと照合する（形式は list-decision-issues.sh と同じ式。slug は --arg で渡す）。
# 移管・改名のリダイレクトで別リポジトリの issue が返っても書き込みへ進まない。番号の一致は確かめない
# shellcheck disable=SC2016  # jq の $ 変数
ROOT_KIND=$(printf '%s' "${ROOT_JSON}" | jq -r -s --arg slug "${REPO_SLUG}" '
  if length != 1 or (.[0] | type) != "object" then ""
  else .[0] as $o
    | if ($o.repository_url | type) != "string"
          or ($o.repository_url | test("\\Ahttps?://[A-Za-z0-9.-]+(:[0-9]{1,5})?/(api/v3/)?repos/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+\\z"; "i") | not)
      then "badrepo"
      elif ($o.repository_url | ascii_downcase | split("/") | .[-2:] | join("/")) != ($slug | ascii_downcase) then "foreign"
      elif $o | has("pull_request") then "pr"
      else ($o.state // "" | strings) end end' 2>/dev/null) \
  || ROOT_KIND=''
case "${ROOT_KIND}" in
  open) ;;
  pr) die 1 "ルート #${ROOT_NUMBER} は PR です（issue ではない）。書き込みは行っていません。--root にトラッキング issue の番号を渡す。" ;;
  '') die 3 "ルート #${ROOT_NUMBER} の状態を読めません（応答が 1 件のオブジェクトでない等）。書き込みは行っていません。" ;;
  badrepo | foreign) die 3 "ルート #${ROOT_NUMBER} を対象リポジトリ ${REPO} の issue と確かめられません（repository_url が無い・形式が違う／別リポジトリの issue。移管・改名でリダイレクトされた可能性）。書き込みは行っていません。" ;;
  *) die 1 "ルート #${ROOT_NUMBER} が open ではありません（${ROOT_KIND}）。書き込みは行っていません。ルートを開き直すか、open なルートで起票し直す。" ;;
esac

# ---- 読み取り: ルート直下と Phase 親の決定 ----
ROOT_SUBS=$(list_subs "${ROOT_NUMBER}" "${REPO_HOST}" "${REPO_SLUG}") \
  || die 3 "ルート #${ROOT_NUMBER} の sub-issues を取得できません。書き込みは行っていません。"

# ルート直下の要素 $1 が phase:N ラベル（大小を区別しない）を持つか。起票時と事後の検証（SKILL.md の検証フェンス）の条件をそろえる
root_sub_has_phase_label() {
  printf '%s' "${ROOT_SUBS}" | jq -e --argjson n "$1" --arg p "${PHASE}" \
    'any(.[]; .number == $n and any(.labels[]?; (.name // "" | ascii_downcase) == "phase:" + $p))' >/dev/null
}
PHASE_LABEL_HINT="この親を使うなら、承認を得てから gh issue edit <番号> --add-label phase:${PHASE} --repo ${REPO} でラベルを付けて再実行する（このスクリプトはラベルを付けない）。"

PHASE_NUMBER=$(state_num phase)
PHASE_CREATED=0
if [[ -n "${PHASE_NUMBER}" ]]; then
  [[ -z "${PHASE_NUMBER_ARG}" || "${PHASE_NUMBER_ARG}" == "${PHASE_NUMBER}" ]] \
    || die 1 "--phase-number ${PHASE_NUMBER_ARG} が状態ファイルの Phase 親 #${PHASE_NUMBER} と違います。"
  PHASE_CREATED=$(jq -rs '[.[1:][] | select(.key == "phase") | .created][0] | if . then 1 else 0 end' "${STATE}") \
    || die 1 "状態ファイルの Phase 親の記録を読めません。"
  # 記録は前回の実行時点の判断。その後に閉じられた・ルートから外された親の下へ起票しないよう、今回の読み取りで確かめ直す。
  # ルート直下にあれば open であること。無ければ、再利用した既存の親は外されたので不可、新設した親（ルートへの紐付けは
  # 最後なので未紐付けがあり得る）は実体を読んで open であること
  ROOT_STATE=$(printf '%s' "${ROOT_SUBS}" | jq -r --argjson n "${PHASE_NUMBER}" '[.[] | select(.number == $n) | .state][0] // ""') \
    || die 3 "ルート直下の Phase 親 #${PHASE_NUMBER} を判定できません。書き込みは行っていません。"
  if [[ -n "${ROOT_STATE}" ]]; then
    [[ "${ROOT_STATE}" == open ]] \
      || die 1 "状態ファイルの Phase 親 #${PHASE_NUMBER} はルート #${ROOT_NUMBER} 直下にあるが open ではありません（${ROOT_STATE}）。書き込みは行っていません。親を開き直すか、新しい状態ファイルで起票し直す。"
    # 再利用した既存の親（created:false）は phase:N ラベルが必須（新設した親のラベルは実物の照合が見る）
    if [[ "${PHASE_CREATED}" == 0 ]]; then
      root_sub_has_phase_label "${PHASE_NUMBER}" \
        || die 1 "状態ファイルの Phase 親 #${PHASE_NUMBER}（再利用した既存の親）に phase:${PHASE} ラベルがありません。書き込みは行っていません。${PHASE_LABEL_HINT}"
    fi
  elif [[ "${PHASE_CREATED}" == 0 ]]; then
    die 1 "状態ファイルの Phase 親 #${PHASE_NUMBER}（再利用した既存の親）がルート #${ROOT_NUMBER} の直下にありません（外された）。書き込みは行っていません。"
  else
    P_JSON=$(get_issue "${PHASE_NUMBER}") \
      || die 3 "状態ファイルの Phase 親 #${PHASE_NUMBER} を読めません。書き込みは行っていません。"
    P_STATE=$(printf '%s' "${P_JSON}" | jq -r '.state // ""') \
      || die 3 "Phase 親 #${PHASE_NUMBER} の状態を読めません。書き込みは行っていません。"
    [[ "${P_STATE}" == open ]] \
      || die 1 "状態ファイルの Phase 親 #${PHASE_NUMBER}（この起票で新設した親）が open ではありません（${P_STATE:-不明}）。書き込みは行っていません。"
  fi
  echo "状態ファイルの Phase 親を使う: #${PHASE_NUMBER}"
elif [[ -n "${PHASE_NUMBER_ARG}" ]]; then
  printf '%s' "${ROOT_SUBS}" | jq -e --argjson n "${PHASE_NUMBER_ARG}" \
    'any(.[]; .number == $n and .state == "open")' >/dev/null \
    || die 1 "--phase-number #${PHASE_NUMBER_ARG} はルート #${ROOT_NUMBER} 直下の open な issue ではありません。"
  root_sub_has_phase_label "${PHASE_NUMBER_ARG}" \
    || die 1 "--phase-number #${PHASE_NUMBER_ARG} に phase:${PHASE} ラベルがありません（起票後の検証で必ず不一致になる）。書き込みは行っていません。${PHASE_LABEL_HINT}"
  PHASE_NUMBER="${PHASE_NUMBER_ARG}"
  echo "指定された Phase 親を再利用: #${PHASE_NUMBER}"
else
  # closed な親は再利用しない（closed 親の下に open issue を残置しない運用）。phase ラベルだけでは同ラベルの
  # 一般 issue に誤マッチするため、Phase 親の題名規約（feat(phase-N): 接頭辞）でも絞り込む
  PHASE_NUMBER=$(printf '%s' "${ROOT_SUBS}" | jq -r --arg p "${PHASE}" \
    '[.[] | select(.state == "open" and ((.title // "") | startswith("feat(phase-" + $p + "):"))
      and any(.labels[]?; (.name // "" | ascii_downcase) == "phase:" + $p))][0].number // empty') \
    || die 3 "ルート直下の Phase 親を判定できません。書き込みは行っていません。"
  if [[ -n "${PHASE_NUMBER}" ]]; then
    echo "既存の Phase 親を再利用: #${PHASE_NUMBER}"
  else
    [[ "$(jq 'has("phase")' "${SPEC_SNAP}")" == true ]] \
      || die 1 "ルート直下に Phase ${PHASE} の open な親が無く、新設に使う spec の phase もありません。gh への書き込みは行っていません。"
    PHASE_CREATED=1
  fi
fi
if [[ -n "${PHASE_NUMBER}" && "${PHASE_CREATED}" == 0 ]] && [[ "$(jq 'has("phase")' "${SPEC_SNAP}")" == true ]]; then
  echo "Phase 親を再利用するので spec の phase は使わない。"
fi
# 再利用する Phase 親の現在の milestone を書き込みの前に読む（付いていない場合だけ後で設定し、付いていれば変えない）
SET_PHASE_MILESTONE=0
if [[ -n "${PHASE_NUMBER}" && "${PHASE_CREATED}" == 0 && -n "${MILESTONE}" ]]; then
  PHASE_JSON=$(get_issue "${PHASE_NUMBER}") \
    || die 3 "Phase 親 #${PHASE_NUMBER} を読めません。書き込みは行っていません。"
  CUR_MS=$(printf '%s' "${PHASE_JSON}" | jq -r '.milestone.title // ""') \
    || die 3 "Phase 親 #${PHASE_NUMBER} の milestone を読めません。書き込みは行っていません。"
  if [[ -z "${CUR_MS}" ]]; then
    SET_PHASE_MILESTONE=1
  elif [[ "${CUR_MS}" != "${MILESTONE}" ]]; then
    echo "注意: Phase 親 #${PHASE_NUMBER} には別の milestone が付いているので変えない（子・sub-issue には spec の milestone を付ける）。"
  fi
fi

# 状態ファイルに記録済みの要素のキーと {キー: 番号}（実物の本文の前提の照合と depends_on_issues の確認で使う）
if [[ "${STATE_EXISTS}" == 1 ]]; then
  DONE_KEYS=$(jq -cs '[.[1:][] | .key]' "${STATE}") || die 1 "状態ファイルの記録を読めません: ${STATE}"
  DONE_NUMS=$(jq -cs '[.[1:][] | {(.key): .number}] | add // {}' "${STATE}") || die 1 "状態ファイルの記録を読めません: ${STATE}"
else
  DONE_KEYS='[]'
  DONE_NUMS='{}'
fi

# ---- 状態ファイルの番号の実物との照合（最初の書き込みより前）----
# 状態ファイルの番号は人が足した行（"number":0 の置き換え）のことがあり、打ち間違えると無関係な issue をツリーへ紐付け、
# 依存の番号にも使ってしまう。spec の要素として作った記録（c<i>・c<i>.s<j>・新設した Phase 親）は、実物が対象リポジトリの
# open な issue（PR ではない。owner:human の child・sub は closed も可）で、題名が spec と同じ（前後の空白は除いて比べる。
# GitHub が題名の前後の空白を落とすため）であることを確かめる。再利用した既存の Phase 親は題名が spec に無いので、上の Phase 親の確認（ルート直下の open）に任せる
if [[ "${STATE_EXISTS}" == 1 ]]; then
  RECORDS=$(jq -rs '.[1:][] | select(.key != "phase" or .created == true) | "\(.key) \(.number)"' "${STATE}") \
    || die 1 "状態ファイルの記録を読めません: ${STATE}"
  # ループの本体は here-string を stdin として継ぐので、gh には </dev/null を渡す（stdin を読む版の gh が残りの行を
  # 食べると、照合が途中で黙って終わる）。照合した件数を記録の行数と突き合わせ、途中で抜けたら止める
  # 件数は jq で数える（awk を前提にしない。前提のコマンドは gh・jq）
  R_EXPECT=$(jq -Rn '[inputs | select(test("\\S"))] | length' <<<"${RECORDS}") || die 1 "状態ファイルの記録を数えられません: ${STATE}"
  R_DONE=0
  while read -r R_KEY R_NUM; do
    [[ -n "${R_KEY}" ]] || continue
    R_WHY=$(record_why "${R_KEY}" "${R_NUM}" "${DONE_NUMS}" </dev/null)
    case $? in
      0) ;;
      3) die 3 "状態ファイルの ${R_KEY} → #${R_NUM} を読めません。書き込みは行っていません。" ;;
      *) die 3 "状態ファイルの ${R_KEY} → #${R_NUM} の内容を読めません。書き込みは行っていません。" ;;
    esac
    [[ -z "${R_WHY}" ]] \
      || die 1 "状態ファイルの ${R_KEY} → #${R_NUM} が実物と合いません: ${R_WHY}。書き込みは行っていません。番号の打ち間違いなら状態ファイルの行を正しい番号に直し、作られていなかったならその行を消して再実行する。人が付け替えたラベル・前提なら実物を spec に戻す。閉じてよいのは owner:human の child・sub だけで、それ以外は開き直す。"
    R_DONE=$((R_DONE + 1))
  done <<<"${RECORDS}"
  [[ "${R_DONE}" == "${R_EXPECT}" ]] \
    || die 3 "状態ファイルの番号の照合が途中で終わりました（${R_DONE}/${R_EXPECT} 件）。書き込みは行っていません。"
fi

# milestone を付ける場合は、open な milestone に同じ題名があることを書き込みの前に確かめる（無ければ issue の作成が
# 途中で失敗し、作成済みの要素だけが残る。closed な milestone には付けない）
MILESTONE_ID=''
if [[ -n "${MILESTONE}" ]]; then
  MS_FOUND=0
  MS_PAGE=1
  while true; do
    MS_RES=$(gh api --hostname "${REPO_HOST}" "repos/${REPO_SLUG}/milestones?state=open&per_page=100&page=${MS_PAGE}") \
      || die 3 "milestone の一覧を取得できません。書き込みは行っていません。"
    # 「<件数> <一致した milestone の node_id。無ければ空>」。node_id は GraphQL の createIssue の milestoneId に使う
    MS_HIT=$(printf '%s' "${MS_RES}" | jq -r --arg m "${MILESTONE}" 'if type != "array" then error("not array") else
      ([.[] | select(.title == $m)] | first) as $h | "\(length) \(if $h == null then "" else ($h.node_id // "" | tostring) end)" end') \
      || die 3 "milestone の一覧を読めません。書き込みは行っていません。"
    MS_LEN="${MS_HIT%% *}"
    MS_NODE="${MS_HIT#* }"
    if [[ -n "${MS_NODE}" ]] || printf '%s' "${MS_RES}" | jq -e --arg m "${MILESTONE}" 'any(.[]; .title == $m)' >/dev/null; then
      MS_FOUND=1
      MILESTONE_ID="${MS_NODE}"
      break
    fi
    [[ "${MS_LEN}" -lt 100 ]] && break
    MS_PAGE=$((MS_PAGE + 1))
  done
  [[ "${MS_FOUND}" == 1 ]] \
    || die 1 "milestone「${MILESTONE}」が ${REPO} の open な milestone にありません（無い・closed）。書き込みは行っていません。milestone を作る・開き直すか、spec・--milestone の値を直す。"
  [[ "${MILESTONE_ID}" =~ ^[A-Za-z0-9_=+/-]+$ ]] \
    || die 3 "milestone「${MILESTONE}」の node_id を一覧の応答から読めません（応答の形の崩れ）。書き込みは行っていません。"
fi

# ---- depends_on_issues の参照先の確認（最初の書き込みより前）----
# spec の検証は番号の形しか見ないので、PR の番号を書いても起票・紐付けは通り、`## 前提` に PR が載る（SKILL.md Step 7 の
# 人の作業の表は前提が PR だと止まり、表全体が出なくなる）。参照先を 1 件ずつ読み、対象リポジトリの issue（PR ではない）で
# あることを確かめる。state（open・closed）は問わない（closed の issue を前提にするのは正当）。
# 確かめるのは状態ファイルに記録の無い（この実行で作る）要素の分だけ。本文の `## 前提` を書くのは作成時だけなので、
# どの要素もそれを作る実行で先に確かめられている。作成済みの要素の分は確かめ直さない（後から参照先が読めなくなっても、
# 作成済みの要素の spec は状態ファイルの照合で変えられないため、確かめ直すと再開が進めなくなる）。
# 番号は重複を除いて 1 回ずつ読み、止めるときはその番号を書いた spec の要素のパスをすべて出す（1 つの要素に同じ番号を
# 2 回書いてもパスは 1 回。要素の中で重複を落としてから group_by〔安定〕で束ねるので、パスは spec の順に並ぶ）。
# 祖先の番号は、読む前に spec の誤りとして止める（implement-issue-tree は祖先〔ルート・Phase 親・親 child〕への依存を無視するので、
# 前提に書いても完了条件として効かない）。比べるのは番号の決まっている祖先だけ: ルート、確定済みの Phase 親（状態ファイル・
# --phase-number・探索で決まった番号）、未作成の sub に対しては状態ファイルに作成済みと記録された親 child。Phase 親を新設する
# 初回の実行の Phase 親と、新規実行（親 child がまだ作られていない）の親 child は番号が無いので比べない
DEP_REFS=$(jq -r --argjson created "${DONE_KEYS}" '[.children | to_entries[] | .key as $i | .value
    | ({k: "c\($i)", p: "children[\($i)]", n: (if has("depends_on_issues") then .depends_on_issues else [] end)},
      ((if has("subs") then .subs else [] end) | to_entries[]
        | {k: "c\($i).s\(.key)", p: "children[\($i)].subs[\(.key)]", n: (.value | if has("depends_on_issues") then .depends_on_issues else [] end)}))
    | select(.k as $k | any($created[]; . == $k) | not)
    | .p as $p | (.n | unique)[] | {n: ., p: $p}]
  | group_by(.n)[] | "\(.[0].n) \(map("\(.p).depends_on_issues") | join("・"))"' "${SPEC_SNAP}") \
  || die 3 "spec の depends_on_issues を読めません（jq の異常終了）。書き込みは行っていません。"
ANCESTOR_WHY="ルート・Phase 親・親 child（祖先）は子孫の前提にできない（implement-issue-tree は祖先〔ルート・Phase 親・親 child〕への依存を無視するので、前提に書いても完了条件として効かない）。depends_on_issues から外す。"
# 未作成の sub の親 child が作成済み（状態ファイルに記録がある）なら、その番号も祖先として読む前に止める。番号で束ねた
# DEP_REFS では親 child かどうかが要素ごとに違う（別の child の sub・child 自身には祖先でない）ので、要素ごとに照合し、
# 違反した sub のパスを親 child の番号ごとに束ね（パスは spec の順）、止めるときは最初の組（spec の順で最初の親 child）
# だけを出す。ルート・Phase 親の検査も最初の違反で止まるのとそろえる。通常の再開で未作成の sub を持つ作成済みの child は
# 最後に作った 1 つだけ（作成順は child → その sub → 次の child）なので、組が 2 つ以上になるのは状態ファイルの行を
# 手で消した場合に限られ、通常は全部の違反が出る。親 child が未作成なら番号が無いので比べない
D_PARENT=$(jq -r --argjson created "${DONE_KEYS}" --argjson m "${DONE_NUMS}" '
  [.children | to_entries[] | .key as $i | $m["c\($i)"] as $pn | select($pn != null)
    | (if .value | has("subs") then .value.subs else [] end) | to_entries[]
    | "c\($i).s\(.key)" as $k | select(any($created[]; . == $k) | not)
    | select(.value | (if has("depends_on_issues") then .depends_on_issues else [] end) | any(.[]; . == $pn))
    | {n: $pn, c: "c\($i)", p: "children[\($i)].subs[\(.key)].depends_on_issues"}]
  | group_by(.n)[] | "\(.[0].n) \(.[0].c) \(map(.p) | join("・"))"' "${SPEC_SNAP}") \
  || die 3 "spec の depends_on_issues と状態ファイルの親 child の番号を照合できません（jq の異常終了）。書き込みは行っていません。"
if [[ -n "${D_PARENT}" ]]; then
  read -r D_NUM D_KEY D_PATHS <<<"${D_PARENT%%$'\n'*}"
  die 1 "spec: ${D_PATHS}: #${D_NUM} は親 child（${D_KEY}）です。書き込みは行っていません。${ANCESTOR_WHY}"
fi
# ループの本体は here-string を stdin として継ぐので、gh には </dev/null を渡す。確かめた件数を番号の行数と突き合わせ、
# 途中で抜けたら（残りの番号を確かめないまま書き込みへ進まないよう）止める
D_EXPECT=$(jq -Rn '[inputs | select(test("\\S"))] | length' <<<"${DEP_REFS}") \
  || die 3 "spec の depends_on_issues の番号を数えられません。書き込みは行っていません。"
D_DONE=0
while read -r D_NUM D_PATHS; do
  [[ -n "${D_NUM}" ]] || continue
  [[ "${D_NUM}" =~ ^[1-9][0-9]*$ ]] \
    || die 3 "spec: ${D_PATHS}: 番号 ${D_NUM} を読めません。書き込みは行っていません。"
  [[ "${D_NUM}" != "${ROOT_NUMBER}" ]] \
    || die 1 "spec: ${D_PATHS}: #${D_NUM} はルートです。書き込みは行っていません。${ANCESTOR_WHY}"
  [[ -z "${PHASE_NUMBER}" || "${D_NUM}" != "${PHASE_NUMBER}" ]] \
    || die 1 "spec: ${D_PATHS}: #${D_NUM} はこの Phase の親です。書き込みは行っていません。${ANCESTOR_WHY}"
  D_JSON=$(get_issue "${D_NUM}" </dev/null) \
    || die 3 "spec: ${D_PATHS}: #${D_NUM} を ${REPO} の issue として読めません（存在しない番号・権限・通信の失敗）。書き込みは行っていません。番号の誤りなら spec を直して再実行する（spec の要素なら depends_on にパスで書く）。"
  # 結果は「ok」か「<種別> <理由>」。種別 pr・foreign は spec の誤り（exit 1）、shape は応答を判定できない（exit 3）。
  # 判定は PR → 別リポジトリ → 番号の食い違いの順（別リポジトリへ移管された issue は、gh が移管先へのリダイレクトを辿って
  # 別の番号の応答を返すので、番号より先にリポジトリを見て spec の誤りとして扱う）。repository_url の無い・文字列でない
  # 応答は、状態ファイルの番号の照合と同じく対象リポジトリの issue と確かめられないとして foreign にする
  D_WHY=$({ printf '%s' "${D_JSON}"; } | jq -r --argjson n "${D_NUM}" --arg slug "${REPO_SLUG}" '
    if type != "object" then "shape issue として読めない"
    elif has("pull_request") then "pr PR である（issue ではない）"
    elif (.repository_url | type) != "string" or (.repository_url | ascii_downcase | endswith("/repos/" + ($slug | ascii_downcase)) | not)
    then "foreign 対象リポジトリの issue ではない（\(.repository_url // "repository_url が無い" | tostring)）"
    elif (.number | type) != "number" or .number != $n then "shape 応答の番号が違う（\(.number | tojson)）"
    else "ok" end' 2>/dev/null) \
    || die 3 "spec: ${D_PATHS}: #${D_NUM} の応答を読めません（JSON でない等）。書き込みは行っていません。"
  case "${D_WHY}" in
    ok) ;;
    "pr "* | "foreign "*)
      die 1 "spec: ${D_PATHS}: #${D_NUM} は ${D_WHY#* }。書き込みは行っていません。depends_on_issues には ${REPO} の issue の番号を書く（spec の要素なら depends_on にパスで書く）。" ;;
    "shape "*)
      die 3 "spec: ${D_PATHS}: #${D_NUM} の応答を判定できません（${D_WHY#* }）。書き込みは行っていません。" ;;
    *) die 3 "spec: ${D_PATHS}: #${D_NUM} の判定結果を読めません。書き込みは行っていません。" ;;
  esac
  D_DONE=$((D_DONE + 1))
done <<<"${DEP_REFS}"
[[ "${D_DONE}" == "${D_EXPECT}" ]] \
  || die 3 "depends_on_issues の参照先の確認が途中で終わりました（${D_DONE}/${D_EXPECT} 件）。書き込みは行っていません。"

# ---- 書き込みの開始: 状態ファイルのヘッダ・ラベル ----
if [[ "${STATE_EXISTS}" == 0 ]]; then
  jq -cn --argjson root "${ROOT_NUMBER}" --arg phase "${PHASE}" --arg milestone "${MILESTONE}" --arg repo "${REPO}" \
    '{v: 3, root: $root, phase: $phase, milestone: $milestone, repo: $repo}' >"${STATE}" \
    || die 1 "状態ファイルを作れません: ${STATE}"
  STATE_EXISTS=1
fi
if [[ -n "${PHASE_NUMBER}" && -z "$(state_num phase)" ]]; then
  state_add phase "${PHASE_NUMBER}" false
fi

# ラベルを確保する。作成に失敗したら（既にある場合を含む）実在を読んで確かめ、無ければ失敗にする
ensure_label() {
  local name="$1" color="$2" err enc res
  write_gap 1
  if err=$(gh label create "${name}" --color "${color}" --repo "${REPO}" 2>&1 >/dev/null); then
    echo "ラベルを作成: ${name}"
    return 0
  fi
  enc=$(jq -rn --arg s "${name}" '$s | @uri') || return 1
  res=$(gh api --hostname "${REPO_HOST}" "repos/${REPO_SLUG}/labels/${enc}" 2>/dev/null) || {
    printf '%s\n' "${err}" >&2
    return 1
  }
  printf '%s' "${res}" | jq -e --arg s "${name}" '(.name // "" | ascii_downcase) == ($s | ascii_downcase)' >/dev/null || {
    printf '%s\n' "${err}" >&2
    return 1
  }
}

ensure_label "phase:${PHASE}" "0075ca" \
  || die 3 "ラベル phase:${PHASE} を確保できません。issue は作っていません。"
# OWNER_LIST は spec の検証の直後に値を確かめてある（owner:human だけ）。ここの未知の値の拒否は、
# 上の検査が崩れたときの二重の防御。owner:joint は新規に発行しないので、ここに色を持たない（#905）。
# bash 3.2 の set -u は空の配列の "${a[@]}" を未定義として止めるので、${a[@]+...} で展開する
for OWNER in ${OWNER_LIST[@]+"${OWNER_LIST[@]}"}; do
  case "${OWNER}" in
    owner:human) COLOR="d93f0b" ;;
    *) die 1 "未知の owner ラベル: ${OWNER}" ;;
  esac
  # owner ラベル無しで作ると人の作業が自動実装に回るため、確保できなければ issue を作らずに止める
  ensure_label "${OWNER}" "${COLOR}" \
    || die 3 "ラベル ${OWNER} を確保できません。issue は作っていません。"
done

# 再利用する Phase 親が milestone 未設定の場合はここで揃える（新規の子だけに milestone が付く不整合を防ぐ）。
# 既に付いている milestone は上書きしない（人が付け替えた値を消さない）
if [[ "${SET_PHASE_MILESTONE}" == 1 ]]; then
  write_gap 1
  gh issue edit "${PHASE_NUMBER}" --milestone "${MILESTONE}" --repo "${REPO}" >/dev/null \
    || die 3 "Phase 親 #${PHASE_NUMBER} に milestone を設定できません。"
fi

# ---- 起票 ----
# 作成は GraphQL の createIssue を alias（i<添字>）で並べた mutation 1 回に最大 BATCH_MAX 件まとめる。REST の
# `gh issue create` へは切り替えない（応答を失った要素を二重に作らないため。再実行が起票マーカーと題名で照合する）。
# spec の文字列は query に入れず、jq が組み立てた {query, variables} を --input で渡す（query は整数の添字と固定の文字列だけ）。
# BATCH_MAX の既定は 10 件。根拠: (1) 作成系の secondary rate limit（コンテンツ作成は毎分 80・毎時 500 程度）は、バッチでも
# 作成 1 件ずつ数えられる前提で、1 リクエストの件数を絞って超過後の再送の幅を小さくする。(2) 1 リクエストを GraphQL の
# 処理時間の上限（約 10 秒）に収める。(3) 応答を失ったときに照合する要素の数を小さく保つ。環境変数では上書きしない
# 各バッチは送る前に「WRITE_INTERVAL_SEC × 件数」秒待つ（write_gap。ヘッダの「書き込みの間隔」）。
BATCH_MAX=10
# リポジトリとラベルの node id と、対象リポジトリの最新の issue 番号（latest）を 1 回だけ読む。応答は対象リポジトリ・ラベル名と
# 照合し、食い違えば issue を作らずに止める（Repository.label(name:) が大小を区別せず引けるかは実物で未確認。引けなければ
# null で止まる）。latest は照合の下限（floor）: これから作る issue の番号は必ずこれより大きい（issue が無ければ 0）。
# 削除・アクセス不可の issue は nodes に null で現れ得るので、null は飛ばして最新の実在の番号を floor にする（先頭が null でも
# 5 件先まで見るので floor が 0 へ落ちにくい）。nodes が空でなく全要素が null なら下限を決められないので、issue を作らずに
# exit 3 で止める（空配列＝issue が 1 件も無いときだけ 0）
ID_QUERY='query($login:String!,$name:String!,$phase:String!,$human:String!){repository(owner:$login,name:$name){id nameWithOwner phase:label(name:$phase){id name} human:label(name:$human){id name} latest:issues(first:5,states:[OPEN,CLOSED],orderBy:{field:CREATED_AT,direction:DESC}){nodes{number}}}}'
REPO_ID=''
PHASE_LABEL_ID=''
HUMAN_LABEL_ID=''
load_ids() {
  local res parsed
  res=$(gh api --hostname "${REPO_HOST}" graphql -f query="${ID_QUERY}" -f login="${REPO_SLUG%%/*}" -f name="${REPO_SLUG#*/}" \
    -f phase="phase:${PHASE}" -f human="owner:human" </dev/null) \
    || die 3 "リポジトリとラベルの node id を取得できません。issue は作っていません。"
  parsed=$(printf '%s' "${res}" | jq -r --arg slug "${REPO_SLUG}" --arg phase "phase:${PHASE}" --arg human "owner:human" --argjson needhuman "${#OWNER_LIST[@]}" '
    .data.repository as $r
    | if ($r | type) != "object" or (($r.nameWithOwner // "") | type) != "string" or (($r.nameWithOwner | ascii_downcase) != ($slug | ascii_downcase)) then error("repo")
      elif ($r.id | type) != "string" or $r.id == "" then error("id")
      elif ($r.phase | type) != "object" or (($r.phase.name // "" | ascii_downcase) != ($phase | ascii_downcase)) or ($r.phase.id | type) != "string" then error("phase")
      elif $needhuman > 0 and (($r.human | type) != "object" or (($r.human.name // "" | ascii_downcase) != $human) or ($r.human.id | type) != "string") then error("human")
      elif ($r.latest | type) != "object" or ($r.latest.nodes | type) != "array" or ($r.latest.nodes | length) > 5
        or ($r.latest.nodes | any(.[]; (. != null) and ((type != "object") or ((.number | type) != "number") or ((.number | tostring | test("^[1-9][0-9]*$")) | not)))) then error("latest")
      elif ($r.latest.nodes | length) > 0 and ($r.latest.nodes | all(.[]; . == null)) then "null-only"
      else [$r.id, $r.phase.id, (if $needhuman > 0 then $r.human.id else "" end), (([$r.latest.nodes[] | select(. != null)][0].number // 0) | tostring)] | join("|") end') \
    || die 3 "node id の応答が対象リポジトリ ${REPO_SLUG}・ラベルと一致しません（応答の形の崩れ）。issue は作っていません。"
  [[ "${parsed}" != null-only ]] \
    || die 3 "対象リポジトリ ${REPO_SLUG} の直近の issue（最大 5 件）がすべて null（削除・アクセス不可）で、照合の下限を決められません。issue は作っていません。gh issue list --repo ${REPO_HOST}/${REPO_SLUG} --state all --limit 5 で直近の issue が読めるか（認証・権限）を確かめ、読める issue が最新になってから同じ spec と状態ファイルで再実行してください。そのまま再実行しても同じく止まります。"
  IFS='|' read -r REPO_ID PHASE_LABEL_ID HUMAN_LABEL_ID INFLIGHT_FLOOR <<<"${parsed}"
  [[ "${REPO_ID}" =~ ^[A-Za-z0-9_=+/-]+$ && "${PHASE_LABEL_ID}" =~ ^[A-Za-z0-9_=+/-]+$ ]] \
    || die 3 "node id の形が不正です。issue は作っていません。"
  [[ "${#OWNER_LIST[@]}" == 0 || "${HUMAN_LABEL_ID}" =~ ^[A-Za-z0-9_=+/-]+$ ]] || die 3 "node id の形が不正です。issue は作っていません。"
  [[ "${INFLIGHT_FLOOR}" =~ ^(0|[1-9][0-9]*)$ ]] || die 3 "最新の issue 番号の形が不正です。issue は作っていません。"
}

# バッチ（引数のキー）を 1 回の mutation で送り、応答を alias ごとに記録する。送る直前に ${INFLIGHT} へキーを書く
# （応答を得られなかった場合に、再実行が送り直す前に照合するため）。返り値: 0 全件を記録した / 2 rate limit の要素だけが残った
# （SETTLE_RL_KEYS。待つ・照合するのは send_batch）。それ以外の失敗は exit 3（記録できなかった要素の行を出す）。
# 全件記録できても gh が非ゼロなら exit 3（再実行すれば記録済みとして進む）。
# 応答は `gh api -i` の出力（状態行・ヘッダ・本文）をそのまま OUT_FILE へ受け、rate limit の判定に使う
send_once() {
  local cnt=$# keys_json rc=0
  keys_json=$(printf '%s\n' "$@" | jq -R . | jq -sc .) || die 3 "バッチのキーを組み立てられません。issue は作っていません。"
  # 本文は 1 行目の起票マーカー（update-issue-tree が起票途中の孤児を黙って Phase へ紐付けないための目印）と空行、spec の本文、
  # `## 前提`（依存の番号は状態ファイルの作成済みの番号と depends_on_issues だけから組み立てる）の順。ROOT_NUMBER・PHASE は
  # 検証済みの正整数、key は本スクリプトが作る phase|cI|cI.sJ だけ。マーカーに #N・依存の語・タスク ID 形を入れない。
  # owner ラベルは要素ごとに spec から引く（phase の要素は owner を持たない）。部分集合を送り直しても並びがずれない
  jq --slurpfile st "${STATE}" --argjson keys "${keys_json}" \
    --argjson root "${ROOT_NUMBER}" --arg phase "${PHASE}" --arg rid "${REPO_ID}" --arg pid "${PHASE_LABEL_ID}" \
    --arg hid "${HUMAN_LABEL_ID}" --arg mid "${MILESTONE_ID}" "${JQ_DEFS}"'
    def bodywithdeps($k; $deps):
    elem($k).body as $b
    | $b + (if ($deps | length) == 0 then ""
      else (if ($b | endswith("\n")) then "\n" else "\n\n" end) + "## 前提\n\n" + ($deps | map("- #\(.)") | join("\n")) + "\n" end);
    ([$st[1:][] | {(.key): .number}] | add // {}) as $m
    | [range(0; $keys | length)] as $idx
    | {query: ("mutation(" + ([$idx[] | "$in\(.):CreateIssueInput!"] | join(",")) + "){"
        + ([$idx[] | "i\(.):createIssue(input:$in\(.)){issue{number}}"] | join(" ")) + "}"),
        variables: ([$idx[] as $n | $keys[$n] as $k | elem($k) as $e
          | expdeps($k; $m) as $deps
          | ("<!-- create-issue-tree:node root=\($root) phase=\($phase) key=\($k) -->\n\n") as $mk
          | bodywithdeps($k; $deps) as $b
          | {("in\($n)"): ({repositoryId: $rid, title: $e.title, body: ($mk + $b),
              labelIds: ([$pid] + (if $e.owner == "owner:human" then [$hid] else [] end))}
              + (if $mid != "" then {milestoneId: $mid} else {} end))}] | add)}' "${SPEC_SNAP}" >"${REQ_FILE}" \
    || die 3 "バッチの要求を組み立てられません。issue は作っていません。"
  : >"${OUT_FILE}" || die 3 "一時ファイルを空にできません。issue は作っていません。"
  # 間隔の待ちは送信の記録（INFLIGHT）より前に置く。待ちの最中の中断は未送信で、照合の猶予の起点も実際の送信時刻のまま
  write_gap "${cnt}"
  INFLIGHT_SENT=$(date +%s)
  inflight_write "$@" || die 3 "送信中の記録 ${INFLIGHT} を書けません。issue は作っていません。"
  # 出力はコマンド置換ではなくファイルへ受ける。bash は前景の子（gh）の終了を待ってから trap を動かすので、送信中に
  # HUP・INT・TERM を受けても、on_signal が応答から番号を取り出して記録できる
  CUR_KEYS="$*"
  gh api -i --hostname "${REPO_HOST}" graphql --method POST --input "${REQ_FILE}" >"${OUT_FILE}" </dev/null || rc=$?
  if ! settle_batch "エラー: "; then
    CUR_KEYS=''
    if [[ "${SETTLE_BAD}" == 0 ]]; then return 2; fi
    printf 'gh の応答（先頭 500 字）: %s\n' "$(head -c 500 "${OUT_FILE}" | tr -c '[:print:]' ' ')" >&2
    if [[ -n "${SETTLE_RL_KEYS}" ]]; then
      echo "rate limit の応答を受けた要素（${SETTLE_RL_KEYS}）は ${INFLIGHT} に残した。何も足さずに再実行すると、作られたかを照合してから送る。" >&2
    fi
    exit 3
  fi
  CUR_KEYS=''
  [[ "${rc}" == 0 ]] || die 3 "gh が終了コード ${rc} で終わりました（${cnt} 件の番号は全件記録済み）。同じ spec と状態ファイルで再実行する。"
}

# 全件を記録し終えたバッチ（引数のキー）の最大の番号まで、照合の下限（INFLIGHT_FLOOR）を進める。これから作る issue の番号は
# 記録済みのどの番号よりも大きいので、次のバッチの照合は今回作った分の全件ではなく直近の分だけを走査すればよい
# （進めないと、後ろのバッチで応答を失った再実行の走査が走査の上限〔SCAN_PAGES_MAX〕に届いて止まる）。
# 全件を記録できていないバッチでは進めない（記録した番号より小さい番号で作られた要素が残り得る）。
# 読めない・数でない場合は進めない（下限が低いのは安全側）
advance_floor() {
  local keys_json top
  keys_json=$(printf '%s\n' "$@" | jq -R . | jq -sc .) || return 0
  top=$(jq -rs --argjson keys "${keys_json}" '[.[1:][] | select(.key as $k | $keys | index($k)) | .number] | max // 0' "${STATE}" 2>/dev/null) || return 0
  [[ "${top}" =~ ^(0|[1-9][0-9]*)$ ]] || return 0
  [[ "${top}" -le "${INFLIGHT_FLOOR}" ]] || INFLIGHT_FLOOR="${top}"
}

# バッチを送る。rate limit の要素が残ったら、応答の待ち時間（retry-after・reset・無ければ 60 秒から倍々）だけ待ってから、
# それらが作られているかを照合し（作られていれば記録し）、未作成のものだけを送り直す。1 バッチあたり RATE_RETRY_MAX 回・
# 合計 RATE_WAIT_TOTAL_MAX 秒まで。超えるなら待たずに exit 3（要素は ${INFLIGHT} に残してあり、時間をおいた再実行が照合する）
send_batch() {
  local attempt=0 waited=0 w rc k
  local -a keys all
  all=("$@")
  keys=("$@")
  while :; do
    rc=0
    send_once "${keys[@]}" || rc=$?
    [[ "${rc}" == 2 ]] || { advance_floor "${all[@]}"; return 0; }
    WAIT_KEYS="${SETTLE_RL_KEYS}"
    attempt=$((attempt + 1))
    w=$(rl_wait_seconds "${attempt}")
    if [[ "${attempt}" -gt "${RATE_RETRY_MAX}" || $((waited + w)) -gt "${RATE_WAIT_TOTAL_MAX}" ]]; then
      {
        echo "エラー: rate limit が続いています（待ち ${waited} 秒・$((attempt - 1)) 回。次の待ち ${w} 秒は上限〔${RATE_RETRY_MAX} 回・${RATE_WAIT_TOTAL_MAX} 秒〕を超える）。待たずに止めます。"
        echo "未確定の要素（${WAIT_KEYS}）は ${INFLIGHT} に残した。時間をおいて、何も足さずに同じ spec と状態ファイルで再実行する（作られたかを照合してから未作成の要素だけを送る）。手で記録する場合は、作られていれば次の行の 0 をその番号に置き換えて状態ファイルの末尾へ足す:"
        for k in ${WAIT_KEYS}; do state_line "${k}" 0 true || echo "  （${k} の行を組み立てられなかった）"; done
      } >&2
      exit 3
    fi
    echo "rate limit の応答を受けた（${WAIT_KEYS}）。${w} 秒待ってから、作られたかを照合して未作成のものだけを送り直す（${attempt}/${RATE_RETRY_MAX} 回目）。"
    wait_sleep "${w}"
    waited=$((waited + w))
    wait_for_grace
    WAIT_KEYS=''
    # shellcheck disable=SC2086  # キーは phase|cI|cI.sJ だけ（空白区切りを意図して分割する）
    reconcile_keys ${SETTLE_RL_KEYS} || exit 3
    if [[ -z "${RECON_PENDING}" ]]; then
      rm -f "${INFLIGHT}"
      advance_floor "${all[@]}"
      return 0
    fi
    read -r -a keys <<<"${RECON_PENDING}"
  done
}

# 未作成の要素を作成順（phase → c0 → c0.s0 → … → c1 → …）に並べ、依存の参照先が同じバッチの中にある・上限に達するたびに
# バッチを送る。依存の参照先は作成順で前にしか無いので、送ったバッチの要素はすべて記録済み。
# CREATE_PLAN の各行は「キー|依存のパス（空白区切り。無ければ -）|owner」（owner は送るときに spec から引く）
create_all() {
  local k d dep bk inb pend=0
  local -a BATCH_KEYS=()
  while IFS='|' read -r k d _; do
    [[ -n "$(state_num "${k}")" ]] || pend=$((pend + 1))
  done <<<"${CREATE_PLAN}"
  [[ "${pend}" == 0 ]] || load_ids
  while IFS='|' read -r k d _; do
    if [[ -n "$(state_num "${k}")" ]]; then
      echo "作成済みを再利用: ${k} → #$(state_num "${k}")"
      continue
    fi
    inb=0
    if [[ "${d}" != "-" ]]; then
      for dep in ${d}; do
        for bk in ${BATCH_KEYS[@]+"${BATCH_KEYS[@]}"}; do [[ "${bk}" == "${dep}" ]] && inb=1; done
      done
    fi
    if [[ ${#BATCH_KEYS[@]} -gt 0 ]] && { [[ "${inb}" == 1 ]] || [[ ${#BATCH_KEYS[@]} -ge ${BATCH_MAX} ]]; }; then
      send_batch "${BATCH_KEYS[@]}"
      BATCH_KEYS=()
    fi
    BATCH_KEYS+=("${k}")
  done <<<"${CREATE_PLAN}"
  if [[ ${#BATCH_KEYS[@]} -gt 0 ]]; then send_batch "${BATCH_KEYS[@]}"; fi
}

# ---- 紐付け（GraphQL の addSubIssue。1 リクエスト 1 組）----
# 同じ親への組が 1 リクエストに並ぶと、途中の組の失敗の後ろの組が先に紐付き並びが崩れるので 1 組ずつ送る
LINK_BATCH_MAX=1
LOOKUP_MAX=25
# 番号 → node id と、親の番号 → その sub-issues の番号（対象リポジトリのものだけ・並び順どおり）。どちらも JSON の連想配列
NODE_IDS='{}'
SUBS_MAP='{}'
# read_nodes の失敗文言の末尾。送信後の再読込では link_stage が差し替える
LINK_NOTE='紐付けは行っていません。'

# 番号の一覧 $1（JSON [{n, subs}]。subs が true の番号は sub-issues も読む）の node id と sub-issues を読み、NODE_IDS・SUBS_MAP へ足す。
# 応答の number・repository・id の形を確かめ、満たさなければ exit 3（null=PR・存在しない番号を含む）。subs は先頭 100 件までを読み、
# それを超える親だけ list_subs（REST・全ページ）で読み直す。query は整数の添字と固定の文字列だけで、値は variables で渡す
read_nodes() {
  local chunks chunk parsed rest_parents p s
  chunks=$(jq -c --argjson m "${LOOKUP_MAX}" '. as $a | [range(0; length; $m)] | map($a[.: (. + $m)])[]' <<<"$1") \
    || die 3 "node id の読み取りの対象を分割できません。${LINK_NOTE}"
  while IFS= read -r chunk; do
    [[ -n "${chunk}" ]] || continue
    jq -n --argjson c "${chunk}" --arg login "${REPO_SLUG%%/*}" --arg name "${REPO_SLUG#*/}" '
      {query: ("query($login:String!,$name:String!" + ([range(0; $c | length) | ",$n\(.):Int!"] | join("")) + "){repository(owner:$login,name:$name){nameWithOwner "
          + ([range(0; $c | length) as $i | "k\($i):issue(number:$n\($i)){id number repository{nameWithOwner}"
            + (if $c[$i].subs then " subIssues(first:100){pageInfo{hasNextPage} nodes{number repository{nameWithOwner}}}" else "" end) + "}"] | join(" ")) + "}}"),
        variables: ({login: $login, name: $name} + ([range(0; $c | length) as $i | {("n\($i)"): $c[$i].n}] | add))}' >"${REQ_FILE}" \
      || die 3 "node id の読み取りの要求を組み立てられません。${LINK_NOTE}"
    : >"${OUT_FILE}" || die 3 "一時ファイルを空にできません。${LINK_NOTE}"
    gh api --hostname "${REPO_HOST}" graphql --method POST --input "${REQ_FILE}" >"${OUT_FILE}" </dev/null \
      || die 3 "紐付け対象の node id・sub-issues を取得できません。${LINK_NOTE}"
    parsed=$(jq -c --argjson c "${chunk}" --arg slug "${REPO_SLUG}" '
      def same: type == "string" and (ascii_downcase == ($slug | ascii_downcase));
      .data.repository as $r
      | if ($r | type) != "object" or (($r.nameWithOwner // null) | same | not) then error("repo") else . end
      | [range(0; $c | length) as $i | $c[$i] as $e | $r["k\($i)"] as $x
        | if ($x | type) != "object" or $x.number != $e.n or (($x.repository.nameWithOwner // null) | same | not)
            or ($x.id | type) != "string" or ($x.id | test("^[A-Za-z0-9_=+/-]+$") | not) then error("node \($e.n)")
          else {n: $e.n, id: $x.id, subs: (if $e.subs | not then "none"
            elif ($x.subIssues | type) != "object" or ($x.subIssues.nodes | type) != "array" or ($x.subIssues.pageInfo.hasNextPage | type) != "boolean" then error("subs \($e.n)")
            elif $x.subIssues.pageInfo.hasNextPage then null
            else [$x.subIssues.nodes[] | select(. != null) | if (.number | type) != "number" or (.repository.nameWithOwner | type) != "string" then error("sub of \($e.n)") else . end
              | select(.repository.nameWithOwner | same) | .number] end)} end]
      | {ids: (map({(.n | tostring): .id}) | add), subs: (map(select(.subs != "none") | {(.n | tostring): .subs}) | add // {})}' "${OUT_FILE}" 2>/dev/null) \
      || die 3 "node id・sub-issues の応答が対象リポジトリ・依頼の番号と一致しません（応答の形の崩れ・PR・存在しない番号）。${LINK_NOTE}"
    NODE_IDS=$(jq -cn --argjson a "${NODE_IDS}" --argjson b "${parsed}" '$a + $b.ids') || die 3 "node id を集計できません。"
    SUBS_MAP=$(jq -cn --argjson a "${SUBS_MAP}" --argjson b "${parsed}" '$a + $b.subs') || die 3 "sub-issues を集計できません。"
  done <<<"${chunks}"
  rest_parents=$(jq -r 'to_entries[] | select(.value == null) | .key' <<<"${SUBS_MAP}") || die 3 "sub-issues を集計できません。"
  for p in ${rest_parents}; do
    s=$(list_subs "${p}" "${REPO_HOST}" "${REPO_SLUG}" </dev/null) || die 3 "#${p} の sub-issues を取得できません。${LINK_NOTE}"
    SUBS_MAP=$(printf '%s' "${s}" | jq -c --argjson a "${SUBS_MAP}" --arg p "${p}" '$a + {($p): map(.number)}') || die 3 "sub-issues を集計できません。"
  done
}

# 親ごとに、spec の順（$1 = [[親, 子]…]）のうち紐付いている子が先頭からの並びで、実物の並びも spec の順であることを確かめる。
# $2 は確かめる親の番号の配列（空配列は全部）。外れていれば案内を stderr に出して exit 3
check_link_order() {
  local bad
  bad=$(jq -r --argjson m "${SUBS_MAP}" --argjson only "$2" '
    group_by(.[0])[] | .[0][0] as $p | select(($only | length) == 0 or any($only[]; . == $p)) | map(.[1]) as $want | ($m[($p | tostring)] // []) as $act
    | ($want | map(. as $w | any($act[]; . == $w))) as $pres
    | ($pres | map(select(.)) | length) as $k
    | ($act | map(select(. as $a | any($want[]; . == $a)))) as $ord
    | select((($pres[0:$k] | all) and $ord == $want[0:$k]) | not)
    | "#\($p) の sub-issues の並びが spec の順と違う（spec の順: \($want | tojson)・実物の並び: \($act | tojson)）"' <<<"$1") \
    || die 3 "sub-issues の並びを検査できません。"
  if [[ -n "${bad}" ]]; then
    printf '%s\n' "${bad}" >&2
    die 3 "親の sub-issues が spec の順の先頭からの並びになっていません（旧版で止まったツリー・人の手による並びの崩れ等）。自動では並べ替えません。spec で後ろにある紐付け済みの要素を GitHub の画面で親から外してから、同じ spec と状態ファイルで再実行する。"
  fi
}

# 組 $1（JSON [[親, 子]…]）を 1 リクエストの mutation で送り、組ごとの結果（ok / err <文言> / unknown）を LINK_RES へ入れる。
# 応答が 1 つのオブジェクトでない・行数が合わないときは全件 unknown。gh の終了コードでは捨てない
send_links() {
  local cnt i line
  cnt=$(jq 'length' <<<"$1") || die 3 "紐付けの件数を数えられません。"
  jq --argjson ids "${NODE_IDS}" '. as $p | {query: ("mutation(" + ([range(0; length) | "$l\(.):AddSubIssueInput!"] | join(",")) + "){"
      + ([range(0; length) | "l\(.):addSubIssue(input:$l\(.)){issue{number} subIssue{number}}"] | join(" ")) + "}"),
      variables: ([range(0; length) as $i | {("l\($i)"): {issueId: $ids[($p[$i][0] | tostring)], subIssueId: $ids[($p[$i][1] | tostring)]}}] | add)}
    | if any(.variables[]; (.issueId | type) != "string" or (.subIssueId | type) != "string") then error("id") else . end' <<<"$1" >"${REQ_FILE}" \
    || die 3 "紐付けの要求を組み立てられません（node id が無い）。"
  : >"${OUT_FILE}" || die 3 "一時ファイルを空にできません。"
  write_gap "${cnt}"
  gh api --hostname "${REPO_HOST}" graphql --method POST --input "${REQ_FILE}" >"${OUT_FILE}" </dev/null || true
  LINK_RES=()
  if line=$(jq -r --argjson pairs "$1" '
      if type != "object" then empty else . as $r | range(0; $pairs | length) as $i | "l\($i)" as $a | $pairs[$i] as $p
      | ($r.data | if type == "object" then .[$a] else null end) as $d
      | if ($d | type) == "object" and ($d.issue | type) == "object" and ($d.subIssue | type) == "object" and $d.issue.number == $p[0] and $d.subIssue.number == $p[1] then "ok"
        else ([$r.errors[]? | select((.path | type) == "array" and .path[0] == $a) | (.message // "") | tostring][0]) as $e
          | if $e != null then "err \($e | gsub("[[:cntrl:]]"; " ") | .[0:200])" else "unknown" end end end' "${OUT_FILE}" 2>/dev/null) \
    && [[ "$(printf '%s\n' "${line}" | grep -c '')" == "${cnt}" ]]; then
    while IFS= read -r line; do LINK_RES+=("${line}"); done <<<"${line}"
  else
    for ((i = 0; i < cnt; i++)); do LINK_RES+=(unknown); done
  fi
}

# 組 $2（JSON [[親, 子]…]）が親 $1 の sub-issues（SUBS_MAP）に紐付いているか
is_linked() {
  jq -e --argjson m "${SUBS_MAP}" --arg p "$1" --argjson c "$2" 'any(($m[$p] // [])[]; . == $c)' >/dev/null <<<'null'
}

# 1 段（$1 = 名前、$2 = JSON [[親, 子]…]。spec の順）を紐付ける。紐付け済みの組は送らない。確認できない組があれば exit 3
link_stage() {
  local name="$1" pairs="$2" pending chunks chunk cnt i res p c failed
  check_link_order "${pairs}" '[]'
  jq -r --argjson m "${SUBS_MAP}" '.[] | select(. as $x | any(($m[($x[0] | tostring)] // [])[]; . == $x[1])) | "紐付け済み: #\(.[1]) → #\(.[0])"' <<<"${pairs}" \
    || die 3 "紐付け済みの組を判定できません。"
  pending=$(jq -c --argjson m "${SUBS_MAP}" '[.[] | select(. as $x | any(($m[($x[0] | tostring)] // [])[]; . == $x[1]) | not)]' <<<"${pairs}") \
    || die 3 "紐付けの組を判定できません。"
  chunks=$(jq -c --argjson m "${LINK_BATCH_MAX}" '. as $a | [range(0; length; $m)] | map($a[.: (. + $m)])[]' <<<"${pending}") \
    || die 3 "紐付けの組を分割できません。"
  while IFS= read -r chunk; do
    [[ -n "${chunk}" ]] || continue
    cnt=$(jq 'length' <<<"${chunk}")
    send_links "${chunk}"
    failed=0
    for ((i = 0; i < cnt; i++)); do
      res="${LINK_RES[$i]-unknown}"
      p=$(jq -r --argjson i "${i}" '.[$i][0]' <<<"${chunk}")
      c=$(jq -r --argjson i "${i}" '.[$i][1]' <<<"${chunk}")
      if [[ "${res}" == ok ]]; then
        echo "紐付け: #${c} → #${p}"
      else
        failed=1
        [[ "${res}" == err* ]] && printf 'GitHub の応答（#%s → #%s）: %s\n' "${c}" "${p}" "${res#err }" >&2
      fi
    done
    [[ "${failed}" == 0 ]] && continue
    # ok でない組がある。親を読み直し、紐付いていれば成功とみなす（保存後に応答が途切れた場合）。確認できない組があれば止める
    LINK_NOTE='送信済みのため紐付けは一部または全部済みの可能性がある。同じ spec と状態ファイルで再実行すれば冪等に回復する。'
    read_nodes "$(jq -c '[.[] | {n: .[0], subs: true}] | unique_by(.n)' <<<"${chunk}")"
    LINK_NOTE='紐付けは行っていません。'
    failed=0
    for ((i = 0; i < cnt; i++)); do
      [[ "${LINK_RES[$i]-unknown}" == ok ]] && continue
      p=$(jq -r --argjson i "${i}" '.[$i][0]' <<<"${chunk}")
      c=$(jq -r --argjson i "${i}" '.[$i][1]' <<<"${chunk}")
      if is_linked "${p}" "${c}"; then
        echo "紐付け: #${c} → #${p}（紐付けは失敗を返したが紐付いていることを確認）"
      else
        failed=$((failed + 1))
        echo "エラー: #${c} を #${p} へ紐付けられません（段 ${name}）。" >&2
      fi
    done
    check_link_order "${pairs}" "$(jq -c '[.[][0]] | unique' <<<"${chunk}")"
    [[ "${failed}" == 0 ]] || die 3 "段 ${name} の紐付けに確認できない組が ${failed} 件あります。後続の紐付けと次の段は送っていません。同じ spec と状態ファイルで再実行する（紐付け済みの組は送り直さない）。"
  done <<<"${chunks}"
}
CREATE_PLAN=$(jq -r --argjson withphase "$([[ "${PHASE_CREATED}" == 1 && -z "${PHASE_NUMBER}" ]] && echo true || echo false)" '
  def row($k; $e): [$k, (($e.depends_on // []) | if length == 0 then "-" else join(" ") end), ($e.owner // "")] | join("|");
  (if $withphase then ["phase|-|"] else [] end)[],
  (.children | to_entries[] | . as $c
    | row("c\($c.key)"; $c.value),
      ((($c.value.subs // []) | to_entries[]) | row("c\($c.key).s\(.key)"; .value)))' "${SPEC_SNAP}") \
  || die 3 "作成の計画を組み立てられません。issue は作っていません。"
# この実行で作る要素（状態ファイルに記録の無いもの）。紐付けで sub-issues を読まない親の判定に使う
FRESH_KEYS=''
while IFS='|' read -r K _ _; do
  [[ -n "${K}" && -z "$(state_num "${K}")" ]] && FRESH_KEYS="${FRESH_KEYS} ${K}"
done <<<"${CREATE_PLAN}"
create_all
if [[ "${PHASE_CREATED}" == 1 && -z "${PHASE_NUMBER}" ]]; then
  PHASE_NUMBER=$(state_num phase)
  [[ -n "${PHASE_NUMBER}" ]] || die 3 "Phase 親の番号が状態ファイルにありません。"
fi

# 作成した issue を下から順に紐付ける: 段 A sub → child、段 B child → Phase 親、段 C Phase 親 → ルート（全 child が済んでから）。
# 今回作った親は sub-issues が空と分かっているので読まない。ルートの sub-issues は冒頭で読んだ ROOT_SUBS を使う
NUMS=$(jq -cs '[.[1:][] | {(.key): .number}] | add // {}' "${STATE}") || die 3 "状態ファイルの記録を読めません。"
FRESH_JSON=$(printf '%s' "${FRESH_KEYS}" | tr ' ' '\n' | jq -R . | jq -sc .) || die 3 "作成したキーの一覧を組み立てられません。"
STAGES=$(jq -c --argjson m "${NUMS}" --argjson root "${ROOT_NUMBER}" "${JQ_DEFS}"'
  def need: if . == null then error("番号が状態ファイルに無い") else . end;
  ($m.phase | need) as $ph
  | {a: [.children | to_entries[] | .key as $i | ($m["c\($i)"] | need) as $cn | (.value | arr("subs") | to_entries[] | [$cn, ($m["c\($i).s\(.key)"] | need)])],
    b: [.children | to_entries[] | [$ph, ($m["c\(.key)"] | need)]],
    c: [[$root, $ph]]}' "${SPEC_SNAP}") \
  || die 3 "紐付けの組を組み立てられません（番号が状態ファイルにありません）。"
NODES=$(jq -c --argjson m "${NUMS}" --argjson root "${ROOT_NUMBER}" --argjson fresh "${FRESH_JSON}" "${JQ_DEFS}"'
  . as $s | [{n: $root, subs: false}] + [$m | to_entries[] | .key as $k | .value as $n
    | {n: $n, subs: (($k == "phase" or (($k | test("^c[0-9]+$")) and ($s | nsubs($k)) > 0)) and (any($fresh[]; . == $k) | not))}]' "${SPEC_SNAP}") \
  || die 3 "紐付けの対象を組み立てられません。"
SUBS_MAP=$(printf '%s' "${ROOT_SUBS}" | jq -c --argjson r "${ROOT_NUMBER}" '{($r | tostring): map(.number)}') || die 3 "ルートの sub-issues を集計できません。"
read_nodes "${NODES}"
link_stage A "$(jq -c .a <<<"${STAGES}")"
link_stage B "$(jq -c .b <<<"${STAGES}")"
link_stage C "$(jq -c .c <<<"${STAGES}")"

echo "result=created root=${ROOT_NUMBER} phase=${PHASE} phase_number=${PHASE_NUMBER} children=${N_CHILDREN}"
