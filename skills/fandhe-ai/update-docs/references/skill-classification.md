# 系統 B の分類（B1〜B4）と抽出関数

SKILL.md の Step 3「Current Skills の更新」から参照する。B2・B3 の節を更新するとき、または系統 B の件数整合を確かめるときに読む。全文を読まず、`grep -n '^##' '<本ファイルの絶対パス>'` で見出しを出し、必要な節だけ行範囲を指定して読む。本ファイルは SKILL.md の「参照索引」のとおり、読み込んだ SKILL.md と同じディレクトリから絶対パスで読む（作業ディレクトリ側の同名ファイルは読まない）。本ファイルを含む `references/<ファイル>` の表記はすべてその絶対パスを指す。前提 CLI は `jq`（無いと判定不能として B4 に倒れる）。

本ファイルは SKILL.md の Step 3 から移した節である。本文中の「Step 3」は SKILL.md の Step 3、「注意事項」は本ファイル末尾の「注意事項（系統 B の判定）」、「検証」節は `references/classification-verify.md` を指す。移動で参照先が変わった箇所（「上の」「下記」「後述」などの指示語、件数整合式の節の末尾にある実測例へのリンク）だけ、参照先の節名・ファイル名に書き換えた。関数定義ブロック（`resolve`・`classify_b`・`extract_b1`・`extract_b2`・`extract_b3`）は本ファイルにだけあり、検証手順もこれを同じシェルで定義してから呼ぶ。

## 系統 A と `.agents/skills/` だけのリポジトリ（SKILL.md Step 3 の補足）

- `.claude/` が無く `.agents/skills/` だけにスキルがあるリポジトリ（Codex / OpenCode だけを使う構成）でも、`skills/` が無ければ SKILL.md の Step 3 系統 A の列挙コマンドが `.agents/skills/` を列挙するため、系統 A で数える（数え漏れない）。系統 B の `WARN: .claude/skills/<name> から実体へ到達できない` はこの構成では想定内で、同じスキルは系統 A で計上済みのため B2・B3 の節には載せない

## 系統 B の列挙と 3 分類

**系統 B: `.claude/skills/` / `.agents/skills/` 配下のスキルの全列挙（列挙対象。カウントの扱いは内訳による）**

本節の次のコードブロックの `-L` 付き find は「`.claude/skills/` と `.agents/skills/` から見える全スキル」を
取りこぼしなく列挙するためのコマンドであり、本ファイル末尾の「注意事項（系統 B の判定）」にある `-L` 無しの
`find .claude/skills ... -type d`（実ディレクトリだけの抽出。用途が異なる）とは別物。
用途の違いは同節を参照。

```bash
# -L で symlink を追従し、.claude/skills/（symlink）と .agents/skills/（実体）の
# 両レイアウトを網羅する。SKILL.md を持つディレクトリのみを抽出し重複排除する。
# （npx skills add は .agents/skills/ に実体を置き .claude/skills/ から symlink する）
find -L .claude/skills .agents/skills -mindepth 1 -maxdepth 1 -type d \
  -exec test -f '{}/SKILL.md' ';' -print 2>/dev/null \
  | sed -E 's#.*/##' | sort -u
```

`find -L` で symlink を追従するため、`.claude/skills/` 配下が symlink でも、また
スキル実体が `.agents/skills/` 側にある場合でも取りこぼさない（`-type d` 単独だと
symlink エントリを除外してしまうため `-L` が必須）。`-exec test -f '{}/SKILL.md' ';'`
はシェル再展開を経由しないため、ディレクトリ名に空白等が含まれても安全。

系統 B の各エントリは**実体の所在**でさらに 3 分類され、`## Current Skills (N)` の
N に含めるかどうかはこの内訳で決まる（系統 B という区分自体がカウントの可否を
決めるわけではない）。

分類は「`.claude/skills/<name>` 自身が symlink か」「`.agents/skills/<name>` 自身が symlink
先か」といった symlink の**位置**では判定しない。`.claude/skills` ディレクトリ自体が
`.agents/skills` を指す symlink であるレイアウト（親 symlink 型）では、配下の
`.claude/skills/<name>` は symlink ではなく実ディレクトリに見える（親越しに見える実体）ため、
symlink の有無を見る判定はこのレイアウトで成立しない。そのため判定基準は「`.claude/skills/<name>`
から `cd -P && pwd -P` で物理解決した先が、`skills/<name>` または `.agents/skills/<name>` の
物理解決先と一致するか」とする。この方式は親 symlink 型・子 symlink 型（`.claude/skills/<name>`
自身が symlink）・実ディレクトリ型のいずれでも同じロジックで判定できる。

系統 A の列挙元は `skills/` の有無で切り替わる（SKILL.md の Step 3 系統 A 参照）ため、B1/B3 の判定も
`skills/` ディレクトリ自体の有無で分岐する。**上流レイアウト**（`skills/` あり。系統 A の
列挙元は `skills/`）と**消費側レイアウト**（`skills/` なし。系統 A の列挙元は `.agents/skills/`）
の 2 通りがあり、`.agents/skills/<name>` への一致がどちらに分類されるかが変わる。

| 区分 | 実体の所在 | N に含めるか | 記載先 |
|------|-----------|------------|--------|
| B1 | `skills/<name>/`（`.claude/skills/<name>` の物理解決先が `skills/<name>` の物理解決先と一致することを検証済み）。**消費側レイアウトでは加えて** `.agents/skills/<name>/`（`.claude/skills/<name>` の物理解決先が `.agents/skills/<name>` の物理解決先と一致することを検証済み）も B1 に含む（系統 A の列挙元が `.agents/skills/` であるため、同じ実体への一致は系統 A で既に計上済み） | 含める（系統 A の列挙で既に計上済み。B1 を理由に N を増減させない） | `## Current Skills (N)` |
| B2 | `.claude/skills/<name>/` が `SKILL.md` を持つ実体で、`skills/<name>/` にも `.agents/skills/<name>/` にも該当せず、`skills-lock.json` にも掲載されていない | 含めない | 「リポジトリ管理スキル（.claude/skills/ に配置）」 |
| B3 | **上流レイアウト限定**: `.agents/skills/<name>/` が `SKILL.md` を持つ実体で、`.claude/skills/<name>` の物理解決先が `.agents/skills/<name>` の物理解決先と一致することを検証済み（`.claude/skills/<name>` 自身が symlink である子 symlink 型・`.claude/skills` 自体が symlink である親 symlink 型のいずれも該当）。`skills/<name>` とは別実体の参照スキルという位置づけのため、`skills/` が存在する上流レイアウトでのみ成立する。消費側レイアウトでは同じ一致は B1 として扱う（B3 に該当するケースが存在しない） | 含めない | 「参照スキル（.claude/skills/ に配置）」 |
| B4 | 誤配置・判定不能（`skills-lock.json` 掲載の実ディレクトリ、物理解決先の不一致・到達不能、別ターゲットへの symlink、`jq` 不在でタイブレーク未実施 等） | 含めない | 指示ファイルには記載しない（stderr へ警告のみ。手動対応が必要な構成問題として扱う） |

## 抽出関数（B1・B2・B3）

B1・B2・B3 の抽出コマンド（シェル関数として定義する。「検証」節でも**同一の関数**を呼び出すため、
コマンド本体はここに一度だけ記述する）。分類の核は単一の分類器 `classify_b`（名前ごとに排他的な
1 分類を出力する）に集約し、`extract_b1`・`extract_b2`・`extract_b3` はその出力を区分でフィルタする
薄いラッパーとして定義する（Step 3・検証節はこの 3 関数を呼び出す）。
いずれも「注意事項」のタイブレークを `classify_b` 自体に組み込んだ自己完結スクリプトとし、
分類ロジックと注意事項の記述が食い違わないようにする。**判定できない・条件を満たさないケースは
B1/B2/B3 から除外して stderr へ警告する（fail-closed）**。除外分は B4 として扱い、本ファイルの「件数整合式」の節で
回収する:

```bash
# 物理パス正規化ヘルパー。symlink（子 symlink 型・親 symlink 型）・実ディレクトリの
# いずれの経路で見えるエントリも `cd -P` で辿った物理パスへ正規化することで、
# symlink の位置に依存しない解決先ベースの判定を可能にする。
# 到達不能（エントリ不在・broken symlink）の場合は空文字列を返す。
resolve() { cd -P -- "$1" 2>/dev/null && pwd -P; }

# classify_b: 系統 B の各名前を B1/B2/B3 のいずれか 1 分類（該当しなければ B4 警告のみ）へ
# 排他的に振り分ける単一分類器。「名前ごとに 1 回だけ判定する」構造で排他性を保証する。
# 出力は "<区分>\t<名前>" 形式（B1/B2/B3 のみ。B4 は stdout に出さず stderr へ WARN する）。
#
# 候補集合: -L 付き全列挙（SKILL.md を持つディレクトリのみ）。「SKILL.md を持たない
# エントリは対象外（B4 にも計上しない）」の既存挙動は、この候補集合の構築自体で維持される。
#
# 判定順序（上から順・排他）:
#   1. .claude/skills/<n> の物理解決先が空（エントリ不在・broken symlink）→ B4 警告
#   2. skills/<n> の物理解決先が非空 かつ 一致 → B1
#   3. skills/<n> の物理解決先が非空 かつ 不一致 → B4 警告（配布実体と解決先不一致）
#   4. .agents/skills/<n> の物理解決先が非空 かつ 一致 →
#        - skills/ ディレクトリが存在する（上流・二重役割レイアウト）→ B3
#          （親 symlink 型・子 symlink 型の双方をこの 1 条件で吸収する。skills/<n> とは
#          別実体の参照スキルという位置づけのため上流レイアウトに限定する）
#        - skills/ ディレクトリが存在しない（消費側レイアウト。系統 A の列挙元は
#          .agents/skills/ そのもの）→ B1（系統 A で既に計上済みの実体へのリンクであり、
#          B3 に分類すると A のカウントと矛盾する）
#   5. .agents/skills/<n> の物理解決先が非空 かつ 不一致 → B4 警告（参照/配布実体と解決先不一致）
#   6. .claude/skills/<n> の物理解決先が .claude/skills 自体の物理解決先直下（.claude/skills/<n>
#      と等価）→ B2 候補 → skills-lock.json タイブレーク（jq 不在→B4／jq exit 0→掲載あり
#      誤配置として B4／exit 1→B2／それ以外→解析失敗として B4。既存の B2 タイブレークをそのまま踏襲）
#   7. 上記いずれにも該当しない（別ターゲットへの symlink 等）→ B4 警告
classify_b() {
  find -L .claude/skills .agents/skills -mindepth 1 -maxdepth 1 -type d \
    -exec test -f '{}/SKILL.md' ';' -print 2>/dev/null \
    | sed -E 's#.*/##' | sort -u |
    while read -r n; do
      p=$(resolve ".claude/skills/${n}")
      if [ -z "${p}" ]; then
        echo "WARN: .claude/skills/${n} から実体へ到達できない（未配置・broken symlink 等。B4 扱い）" >&2
        continue
      fi

      s=$(resolve "skills/${n}")
      if [ -n "${s}" ]; then
        if [ "${p}" = "${s}" ]; then
          printf 'B1\t%s\n' "${n}"
        else
          echo "WARN: .claude/skills/${n} の解決先が skills/${n} と一致しない（B4 扱い）" >&2
        fi
        continue
      fi

      a=$(resolve ".agents/skills/${n}")
      if [ -n "${a}" ]; then
        if [ "${p}" = "${a}" ]; then
          # skills/ が存在しない消費側レイアウトでは .agents/skills/ が系統 A の
          # 列挙元そのものであるため、この一致は B3（参照スキル）ではなく B1
          # （系統 A で計上済みの実体へのリンク）として扱う。B3 のまま倒すと
          # 「A に含める」と「B3 は N に含めない」が矛盾する。
          if [ -d skills ]; then
            printf 'B3\t%s\n' "${n}"
          else
            printf 'B1\t%s\n' "${n}"
          fi
        else
          echo "WARN: .claude/skills/${n} の解決先が .agents/skills/${n} と一致しない（B4 扱い）" >&2
        fi
        continue
      fi

      c=$(resolve ".claude/skills")
      if [ -n "${c}" ] && [ "${p}" = "${c}/${n}" ]; then
        if [ -f skills-lock.json ]; then
          if ! command -v jq >/dev/null 2>&1; then
            echo "WARN: jq が見つからないため ${n} の skills-lock.json タイブレークを判定できない（B4 扱い。jq を導入するか手動確認する）" >&2
            continue
          fi
          jq -e --arg n "${n}" '.skills[$n] != null' skills-lock.json >/dev/null 2>&1
          jq_status=$?
          # jq の終了ステータスは 0=真（掲載あり）/ 1=偽（掲載なし）/ それ以外=実行時
          # エラー（不正な JSON 等）の3値。0/1 以外を「掲載なし」と誤読すると
          # 壊れた skills-lock.json のときに誤配置スキルが素通りして B2 に混入する
          # ため、エラーは fail-closed で B4 に倒す（jq 不在時と同じ扱い）。
          if [ "${jq_status}" = "0" ]; then
            echo "WARN: ${n} は .claude/skills/ が実ディレクトリのまま skills-lock.json に掲載されている（symlink 化検討対象。B4 扱い）" >&2
            continue
          elif [ "${jq_status}" != "1" ]; then
            echo "WARN: skills-lock.json の解析に失敗した（jq exit=${jq_status}）ため ${n} のタイブレークを判定できない（B4 扱い）" >&2
            continue
          fi
        fi
        printf 'B2\t%s\n' "${n}"
        continue
      fi

      echo "WARN: ${n} は skills/ にも .agents/skills/ にも対応する実体がなく、.claude/skills 直下の実体でもない（別ターゲットへの symlink 等。B4 扱い）" >&2
    done
}

extract_b1() { classify_b | awk -F'\t' '$1 == "B1" { print $2 }'; }
extract_b2() { classify_b | awk -F'\t' '$1 == "B2" { print $2 }'; }
extract_b3() { classify_b | awk -F'\t' '$1 == "B3" { print $2 }'; }

```

このブロックは `resolve`・`classify_b`・`extract_b1`・`extract_b2`・`extract_b3` の
**関数定義のみ**を含み、実行は含まない（「検証」節がこのブロックをそのまま `source` する前提の
ため。関数呼び出しをここに含めると、source した時点で listing の副作用が走り、検証時の出力と
混同される）。`extract_b1`/`extract_b2`/`extract_b3` はそれぞれ呼び出しのたびに `classify_b`
（内部で候補集合の走査を行う）を独立に実行するため、複数回呼び出すと stderr の `WARN:` 行も
その回数分出力される（人間向けの理由説明として許容する。件数算出は「検証」節の名前集合差分で
行い、stderr の行数には依存しない）。
Step 3 でのカウント用途には、このブロックを読み込んだ**別のシェル**で
`extract_b2` と `extract_b3` を呼び出す（標準出力がそのまま各セクションの掲載一覧になる）:

```bash
extract_b2   # リポジトリ管理スキルの掲載一覧
extract_b3   # 参照スキルの掲載一覧
```

分類の原則は**実体の所在を第一基準**とする。`skills-lock.json` の `skills` キーの掲載一覧は
上流リポジトリでは参照スキルのみ、消費側リポジトリでは配布スキル全件を指し、リポジトリの
役割によって意味が反転するため、実体の所在だけで判別できない曖昧ケースのタイブレークにのみ
使う（詳細は「注意事項（系統 B の判定）」の実ディレクトリ型リポジトリの項を参照。`classify_b` の B2 判定はこの
タイブレークを実装済みであり、`jq` が無い環境ではタイブレーク判定自体を行わず B4 として
除外・報告する。フェイルクローズにより、判定できないケースを誤って B2 に含めることはない）。

- 指示ファイルの「リポジトリ管理スキル（.claude/skills/ に配置）」「参照スキル（.claude/skills/ に配置）」の各セクションを B2・B3 で更新する
- セクションが存在しない場合は新規作成する

## 件数整合式

**件数整合式（プレースホルダー。対象リポジトリで都度実測する）**: 系統 A・B1・B2・B3・B4 の
件数は対象リポジトリの構成変更のたびに変わるため、`SKILL.md` 本文には固定値を持たない。
各系統の抽出コマンドを実行し、次の 2 本の等式が実測値で成立することを確認する。

**B4 は stderr の `WARN:` 件数を数えるのではなく、名前集合の差分で求める**
（`B4 = B − (B1 ∪ B2 ∪ B3)`、名前ベースの `comm` で算出）。件数の単純合算では、
同じ名前が B2・B3 双方のループで異なる理由により WARN される場合（例: `skills-lock.json`
掲載かつ symlink 化もされていない実ディレクトリ型リポジトリの誤配置スキル）に二重計上され、
逆に「B2 にも B3 にも該当せず、かつどちらのループの走査対象にもならない」ケース
（`.claude/skills/<name>` が `skills/<name>` でも `.agents/skills/<name>` でもない
別ターゲットへの symlink 等）は WARN 自体が出ないため取りこぼす。名前集合の差分であれば
これらのケースも機械的に B4 として回収でき、`WARN:` はあくまで人間向けの理由説明として
併用する（`references/classification-verify.md` の実行手順を参照）。

| 等式 | 意味 |
|------|------|
| `B1 + B2 + B3 + B4 = B（-L 付き全列挙）` | 系統 B の内訳（B1/B2/B3/B4）が全列挙件数と一致する（`B4 = B − (B1 ∪ B2 ∪ B3)` の名前集合差分で算出。B1/B2/B3 が互いに排他であることも合わせて確認する） |
| `A − B1 = B1 に現れない配布スキル数` | 系統 A のうち `.claude/skills/` に symlink されていない配布スキルの件数 |

等式が成立しない場合は、B2・B3 の抽出コマンド（タイブレーク含む）またはカウント方法に
誤りがある。B4 が 1 件以上出た場合は、対応する `WARN:` の内容に従って手動で構成を
確認する（symlink 化・タイブレーク再実施等。update-docs 自身は構成を変更しない）。具体的な
数値例（実測スナップショット）は [measurement-example.md](measurement-example.md)
（本ファイルと同じディレクトリ配下。上流リポジトリ `agent-cli-skills` 専用の値であり、
他リポジトリでの期待値ではない）を参照。

## 注意事項（系統 B の判定）

- **`.claude/skills/` の実ディレクトリ抽出（用途が異なる点に注意）**: `find .claude/skills -maxdepth 1 -mindepth 1 -type d`（`-L` を付けない）は「symlink ではない実ディレクトリ = そのリポジトリ固有の管理スキル」を狙った抽出コマンドだが、**`.claude/skills` 自体が `.agents/skills` を指す symlink であるレイアウト（親 symlink 型）では、配下の全エントリが symlink ではなく実ディレクトリに見えるため、このコマンドは常に空を返し B2 判定には使えない。** 系統 B の分類は `classify_b`（`resolve` による物理解決先の比較）を基準とし、`-L` 無し find は用途を持たない。全列挙が必要な場面では必ず `-L` 付きの版（「抽出関数（B1・B2・B3）」の `classify_b` の候補集合構築コマンド）を使う
- **`github-docs` 等の扱い**: `.claude/skills/github-docs`（子 symlink 型なら symlink、親 symlink 型なら実ディレクトリに見える）の物理解決先が `.agents/skills/github-docs` の物理解決先と一致するため、`classify_b` は本リポジトリ（`skills/` が存在する上流レイアウト）では `github-docs`・`anthropic-claude-code` 等を B3（参照スキル）に分類する。これは B2 からの除外であって指示ファイルからの除外ではなく、「参照スキル（.claude/skills/ に配置）」節に記載する。`skills/` を持たない消費側レイアウトでは同じ一致は B1 として扱われる（「系統 B の列挙と 3 分類」の表を参照）
- **実ディレクトリ型リポジトリでの振る舞い**: `.claude/skills/<name>` が実ディレクトリで配置されているリポジトリ（`.claude/skills` が実ディレクトリ運用の消費側リポジトリ等）では、実体が `.claude/skills/<name>` 直下にあるかどうかだけで判定すると外部取り込みスキルまで拾ってしまい「リポジトリ管理スキル」節が過大になり得る。`classify_b` は物理解決先の一致を優先することで、実ディレクトリか symlink かに関わらず次の順でタイブレークする:
  1. 物理解決先が `skills/<name>/` の物理解決先と一致する → 配布スキル（系統 A・B1）。リポジトリ管理スキルではない
  2. 物理解決先が `.agents/skills/<name>/` の物理解決先と一致する →
     `skills/` ディレクトリが存在する（上流・二重役割レイアウト）場合のみ参照スキル（B3）。
     `skills/` ディレクトリが存在しない消費側レイアウトでは `.agents/skills/` が系統 A の
     列挙元そのものであるため、同じ一致は B3 ではなく配布スキル（系統 A・B1）として扱う
  3. `skills-lock.json` があるのに `jq` が使えない → 判定不能。`jq` 不在時にタイブレーク自体をスキップして誤って B2 に含めることは fail-closed 原則に反するため、B4（判定不能）として除外し stderr へ警告する
  4. `skills-lock.json` の `skills` キーに名前がある → 外部から取り込んだスキルが symlink 化されていない誤配置。リポジトリ管理スキルではなく、symlink 化を検討すべき構成上の問題として B4 で報告する（update-docs 自身は構成を変更しない）
  5. 上記いずれにも該当しない実体のみをリポジトリ管理スキル（B2）として扱う
- **B3 の解決先検証**: `.agents/skills/<name>` に実体があるだけでは B3 に分類しない。
  `.claude/skills/<name>` の物理解決先（`cd -P` で正規化した絶対パス）が `.agents/skills/<name>`
  の物理解決先と一致することまで確認する（親 symlink 型では `.claude/skills/<name>` 自身は
  symlink ではないため、「symlink であること」は要求条件にしない）。解決先が不一致・
  `.claude/skills/<name>` から実体へ到達できない場合は「参照スキルとして未リンク／誤配置」で
  あり B4 として除外し stderr へ警告する（誤って B3 に含めない）。この B3 判定自体が
  `skills/` ディレクトリの存在する上流レイアウトに限定される点は「系統 B の列挙と 3 分類」の表と、本項目の直前の実ディレクトリ型リポジトリの項のタイブレーク
  一覧を参照（消費側レイアウトでは同じ解決先一致を B1 として扱う）
- **`.agents/skills/` だけにあるスキル**: `.claude/skills/` が無く `.agents/skills/<name>/SKILL.md` だけがある構成では、`skills/` が無ければ系統 A が `.agents/skills/` を列挙して数えるため `## Current Skills (N)` の N に入る（系統 B では B4 の `WARN:` になるが、系統 A で計上済みなので B2・B3 の節には載せない）。`skills/` がある上流レイアウトで `.agents/skills/<name>` だけが `.claude/skills/` から未リンクの場合は、系統 A の対象外で B4 になり、どの節にも載らない。この構成では `.claude/skills/<name>` へのリンクを作るか別管理にするかを手動で決める（update-docs 自身は構成を変更しない）

SKILL.md の「注意事項」から移した原文:

- **空出力の扱い**: `2>/dev/null` はディレクトリ不在（例: `.agents/skills` が無いリポジトリ）を許容する目的に限る。空出力を即座に「0 件」と判断せず、対象ディレクトリ自体の存在を先に確認する
