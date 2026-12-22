# 検証・よくある失敗・注意事項の詳細

検証・よくある失敗・注意事項・sandbox の詳細。

## sandbox 環境での実行の詳細

このスキルはネットワーク越しの GitHub 操作（`gh repo view` / `gh issue create`（Step 3 のルート作成だけ）/ `gh api graphql`（Step 5 の `createIssue`・`addSubIssue` の mutation と node id・sub-issues の読み取り、Step 6 のスクリプトの読み取り、検証フェンスの読み取り）/ `gh label create` / `gh api .../sub_issues`（REST の全ページ読み）。REST と GraphQL の API 上限は別枠。Step 1 の `scripts/list-decision-issues.sh` と Step 7 の `scripts/human-blockers.sh` は `gh api graphql`（query のみ）と、読み切れない分の `gh api .../sub_issues`・`gh api .../issues/<N>` を読むだけで、書き込みもファイルの作成もしない。依存の抽出には同梱の `scripts/declared-deps-filter.jq` を読むだけで、ほかのスキルのスクリプトは実行しない）を必須とする。該当コマンドはコマンド単位で sandbox 無効にして実行する。ネットワーク遮断を解除できない環境では実行できない。`.git`・`.agents`・`.codex` へ書く手順は無い。Step 4 の spec と Step 5 の状態ファイルは、Step 4 のフェンスが OS の一時ディレクトリの下に `mktemp -d` で作る利用者専用の作業ディレクトリに置く（ワークスペース外への書き込み。状態ファイルは再実行に使うため残す）。Step 5 のスクリプトは状態ファイルの隣にロックのディレクトリ（`<状態ファイル>.lock`）を作り、終了時に消す。バッチを送る間だけ、応答を失う場合に備えて送信中の要素のキーを `<状態ファイル>.inflight` に書き、全件を記録したら消す。Step 5・Step 6 のスクリプトは一時ファイルを `mktemp` で作り（OS の一時ディレクトリ＝ワークスペース外への書き込み）、成否によらず削除する。`codex exec` では昇格要求が出ないため、ネットワークを使えずコマンドを実行できなかったときは、書き込みをせず、できなかった旨を報告して止める。

## 検証フェンスの比較の内容

- Phase ごとに次のフェンスを実行し、Phase 親がルートの sub-issue にあることと、Phase 親の子と各子の sub-issue の
  番号・ラベルを spec・状態ファイルと比べる。ルート・Phase 親・各子の sub-issues は GraphQL の `subIssues` で 1 回に読む
  （題名・本文は読まない）。GraphQL が失敗した・`errors` がある・応答の形が崩れている・どこかが 1 ページに収まらない（`subIssues` が 100 件、
  ラベルが 20 件を超える）ときは、stderr に知らせて REST の sub_issues を全ページ（1 ページ最大 100 件）読む正本の経路へ戻る。
  sub-issue は別リポジトリの issue でもよく番号はリポジトリごとなので、`repository`（REST では `repository_url`）が
  対象リポジトリのものだけを比べる。ラベル名は GitHub と同じく大小を区別しない。gh を呼ぶ前に、状態ファイルの
  番号が別の要素・ルートと重なっていないことも確かめる。一致しなければ不一致の要素（`c0.s1` のような spec のパス）を出して exit 1 になる。
  比べるのは、Phase 親がルートの sub-issue で `phase:N` ラベルを持つこと、spec の各子が Phase 親の sub-issue にあること、
  今回記録した子が Phase 親の中で spec と同じ相対順序で並ぶこと（再利用した親の既存の子が間に挟まってもよい）、
  各子の sub-issue が状態ファイルの番号と順序まで一致すること（sub-issue の無い子は 0 件）、全件に `phase:N`
  ラベルがあること、`owner:` で始まるラベルが spec の `owner` と一致すること（`""` ならどの owner ラベルも無い。
  sub-issue を持つ子には付いていない）である。値は Step 5 と同じく単一引用符のプレースホルダで示し、エージェントは
  置き換える前にも同じ形式（`^[A-Za-z0-9_./-]+$`）を確かめる。

## よくある失敗の一覧

| 問題 | 回避策 |
|------|--------|
| 範囲外の Phase の決定 issue を、直下だけを読む・近い題名を採る・複数候補から選ぶ形で推測する | `scripts/list-decision-issues.sh` で完全一致 1 件だけを `depends_on_issues` に使う。0 件と 2 件以上は止めて確認する |
| `--root` を指定せず 2 回目の部分起票でルート issue が重複作成される | 2 回目以降は必ず `--root <既存ルートissue番号>` を渡す |
| 題名・本文をシェルのフェンスへ書き、`$(...)` やバッククォート・heredoc の終端と同じ行が実行される | 題名・本文は Step 4 の spec にファイル作成で書き、Step 5 のスクリプトに渡す |
| 起票が途中で止まり、やり直しで issue が二重にできる | 原因を直して同じ spec と同じ状態ファイルで Step 5 を再実行する（作成済みは再利用され、紐付け済みは送られない）。応答を得られなかった・番号を取り出せなかった・rate limit の要素は、何も足さずに再実行すれば送り直す前に照合される。判断できないと止まったときと、それ以外で stderr に `{"key":` の行が出ていれば、先に Step 5 の表のとおり状態ファイルへ記録する |
| 途中で止まった issue を update-issue-tree の孤児の再配置で紐付けようとして exit 12 になる | 別の手段で紐付けず、Step 5 を同じ spec と同じ状態ファイルで再実行して直す（止まった Phase の作業ディレクトリは消さない） |
| 再実行で Step 4 の作業ディレクトリのフェンスをもう一度実行し、新しい状態ファイルで issue が二重にできる | 作業ディレクトリは最初に 1 回だけ作り、控えた `WORK_DIR` のパスを再実行でも使う |
| sub-issue から先行する child への依存を親 child に書き、sub-issue が人手の作業を待たずに着手される | 依存は sub-issue 自身の `depends_on` に書く（例 `"c0"`）。親 child の依存は子へ継承されない |
| sub-issue を持つ子に `owner:human` を書いて spec が拒否される | 子の `owner` は `""` にし、sub-issue ごとに判定して書く |
| 人とエージェントの作業が混ざるタスクを `owner:joint` の 1 issue として spec に書き、spec が拒否される | Step 1 のとおり準備 → 人の作業（`owner:human`）→ 反映の 3 段の子 issue に分け、`depends_on` で繋ぐ |
| `--root` 追記時に既存ルートの milestone が未設定なのに気づかず milestone なしで起票してしまう | リポジトリに milestone が存在する場合、Step 2.5 は継承結果が空ならユーザー確認フローへ自動的に合流する（確認で milestone を選ぶとルート issue にも反映される）。milestone が 1 件もない非運用リポジトリでは非運用ガードによる milestone なし起票が正常動作 |
| closed 親の下に open issue が残置される | Phase 親を close する前に全子 issue の close を確認する |
| Step 6 の本文を手書きのプレースホルダーのまま `gh issue edit` してルート本文が雛形で上書きされる | 実ツリーから表を生成する `scripts/create-root-body.sh`（新規作成）・`scripts/merge-root-body.sh`（`--root`）を使う。検査ガードに引っかかったら本文を送らず中止される |
| Step 6 到達前に中断し、雛形のままのルートが残った | `--root <ルート番号>` を付けて再実行する。プレースホルダー行は今回の Phase 行へ置き換わる |
| 人手 issue（`owner:*`）を置いたツリーを `skipLabels` なしで `implement-issue-tree` に渡し、人手 issue まで自動実装の対象になる | `skipLabels: ["owner:human","owner:joint"]` を付けて実行する。ラベルは本人だけに効き子孫へ継承されない |
| 承認を却下したのに後続の作業が着手された。または却下後に後続が blocked のまま止まっている | 前者は、承認の issue を completed で閉じていないか確かめ、reopen して `gh issue close <番号> --reason "not planned"` で閉じ直す（close の理由が completed の前提は解消と扱われる）。後者は想定どおり（not planned・duplicate で閉じた前提に依存する issue は implement-issue-tree が blocked にする）。承認し直すなら前提を reopen して completed で閉じ直し、前提から外すなら後続の本文の `## 前提` を直してから再実行する |
| `--granularity` に `2 h`・`2`・`0h` 等を渡して中断される | 正整数+h 形式（`^[1-9][0-9]*h$`。例: `2h`・`4h`）で指定する |

## 注意事項: ページネーション

- ページネーション: sub-issues は GraphQL の `subIssues`（100 件まで）で読み、読み切れない親（100 件を超える、ラベルが 20 件を超える）だけ REST の `per_page=100&page=N` でページングして全件取得する

## 注意事項: 起票スクリプトと人手タスク

- Step 4・Step 5 の起票と紐付けは `scripts/create-phase-issues.sh`。題名・本文は spec のファイルにだけ書き、シェルのフェンスへ書き戻さない。`phase:N`・owner ラベルの事前作成、GraphQL の `createIssue` の応答から alias ごとに番号を取り出す処理、番号から GraphQL で node id を引いて `addSubIssue` で紐付ける処理（database id は使わない）はスクリプトが行う
- 人手タスクは `owner:human` ラベルで区別し、sub-issue を持つ issue には付けない。`owner:joint` は新規に発行せず、人とエージェントの作業が混ざるタスクは準備 → 人の作業 → 反映の 3 段に分ける（既存ツリーに残る `owner:joint` は同じ `skipLabels` で待たせる）。依存する実装 issue は spec の `depends_on`（要素のパス）/ `depends_on_issues`（既存の番号）に書き（sub-issue の依存は sub-issue 自身に書く）、`## 前提` 節の行頭 `- #N` はスクリプトが足す。`implement-issue-tree` は `skipLabels` 付きで呼ぶ（Step 1・Step 4 参照）
