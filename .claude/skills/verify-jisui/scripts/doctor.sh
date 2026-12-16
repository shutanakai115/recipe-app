#!/bin/zsh
# usage: .claude/skills/verify-jisui/scripts/doctor.sh   (from the worktree root; read-only)
ng=0
ok() { print "OK   $1" }
bad() { print "NG   $1"; ng=1 }
[[ -f e2e.config.ts && -f wrangler.jsonc ]] || { print "NG   じすいログの worktree の根で流す"; exit 1 }
[[ -d node_modules/e2e ]] && ok "node_modules" || bad "pnpm install が未実行"
grep -q "'CI=true'" e2e.config.ts && ok "AI は手元(CI=true)" || bad "e2e.config.ts の CI=true が無い。本物の Workers AI を呼んでしまう"
[[ -f .mcp.json ]] && grep -q '"e2e"' .mcp.json && ok ".mcp.json に e2e" || bad ".mcp.json に e2e が無い。main を取り込む"
export WRANGLER_HIDE_BANNER=true
hh=$(pnpm exec wrangler d1 execute DB --local --json --command "SELECT count(*) AS n FROM dishes WHERE household_id = 'hh_demo'" 2>/dev/null | grep -o '"n": *[0-9]*' | grep -o '[0-9]*$')
[[ -n $hh && $hh -gt 0 ]] && ok "ローカル D1 にデモの家(料理 $hh 件)" || bad "デモの家が無い。pnpm db:migrate:local && pnpm db:seed:local"
pnpm exec e2e doctor >/dev/null 2>&1 && ok "e2e doctor" || bad "e2e doctor が通らない。pnpm exec e2e doctor を読む(chromium が無ければ pnpm exec e2e-web install chromium)"
[[ -f .e2e/logs/app.log ]] && print "INFO 前回のアプリのログ: .e2e/logs/app.log"
exit $ng
