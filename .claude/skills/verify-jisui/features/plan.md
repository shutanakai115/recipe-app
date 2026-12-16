# 予定

開いて最初の画面。週か月のカレンダーで日を選び、その日の朝食・昼食・夕食の献立を見て、作ったら「いただきます」で記録する。前の日の食事の感想もここで答える。

## Sub-features

- `plan-calendar`: 「前の週」「次の週」、「週」「月」の切り替え、日の選択。
- `plan-day`: 選んだ日の献立(時間ごとの region)。人数・時間を変える、ずらす・やめる。
- `plan-eat`: 「<時間>をいただきます」で記録する。
- `plan-add`: 「献立に追加」で、その日に料理を置く。
- `plan-yesterday`: 「前の日の食事」で「答える」。

## How to get to it (user POV)

- タブ「予定」(`/`)。
- 料理の一覧・詳細の「献立に追加」からも予定に入る(`dishes.md`)。

## Driving it with e2e MCP

Preconditions: seed 直後。今日には朝食(親子丼)と夕食(豚の生姜焼き)の予定がある。

- **日を見る**: `screen.getByRole('region', 'カレンダー')` の `gridcell` は名前が `12/16(水) 今日 予定2件` の形。今日の gridcell は `[selected]`。見出し「今日<日付>」の下に region「<日付>の献立」がある。
- **週を動かす**: `screen.getByRole('button', '次の週').tap()`。見出し(`12/13(日)〜12/19(土)` の形)が7日進む。
- **いただきます**: `screen.getByRole('button', '夕食をいただきます').tap()` のあとに開くシートは `observe` で確かめてから進める。
- **献立に追加**: `screen.getByRole('button', '献立に追加').tap()`。開くシートは `observe` で確かめる。
- **証拠**: 操作の前と後の献立の region のスクショと、`meals`・`cook_logs`・`meal_plans` の該当の行。

## Gotchas

- 日付は seed した日からの相対。テストに日付の文字列を書かず、`今日` を含む gridcell や region で選ぶ。
- 献立の各行のボタン名には料理名と時間が入る(「豚の生姜焼きのレシピを見る」「時間を変える(今は夕食)」)。同じ料理が2つの時間にあると重なるので、時間の region(`getByRole('region', '夕食')`)で絞る。
