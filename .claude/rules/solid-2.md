---
paths:
  - "src/client/**/*.tsx"
  - "src/client/**/*.ts"
---

# Solid 2.0: not React, not Solid 1.x

A component function runs once, at mount. Updates flow from signals and stores to the JSX expressions that read them. Treat Solid 1.x knowledge as wrong here.

This app renders in the browser only (`render()` into an empty body) and its API is Hono. Skip anything about SSR, hydration, `"use server"`, `live()` or SolidStart.

Trimmed from solid2-agent-kit 0.30.0. Look up an API form in `node_modules/solid-js/CHEATSHEET.md`, which matches the installed version. For longer patterns, list the headings of `.claude/skills/solid-2/SKILL.md` and read the section you need; the whole file is about 170 KB.

## Reading

1. Never destructure props at component level, and never read `props.x`, a signal or a memo at the top of a component body. Both freeze the value. Read in JSX, a memo, an effect compute or a handler. Rest props: `omit(props, "label")`. Inside a handler, destructuring to capture the current value is fine.
2. Do not silence `[STRICT_READ_UNTRACKED]` with `untrack()`. Move the read. `untrack` is for a value that is meant to be read once.
3. Components return once. Put conditions in JSX (`<Show>`, `<Switch>`, a ternary), not in an early return on a reactive value.
4. Do not narrow with `value()!`. Use `<Show when={value()}>{(v) => ...}</Show>`. Add `keyed` only when a new identity must remount the children.

## Deriving and effects

5. Derived state is a function or a memo, never a signal kept in step by an effect. To reset a signal when a source changes, use a writable derivation: `createSignal(() => { source(); return initial })`.
6. `createEffect(compute, apply)`: all reactive reads go in `compute`. `apply` returns a cleanup function or nothing, so write it with a block body. Returning anything else halts all updates in a dev build.
7. Effects do not compare values. Read a memo in `compute` to skip equal results.
8. Component setup and teardown is `onSettled(() => { ...; return cleanup })`. Inside that callback, `onCleanup`, `flush()` and creating a memo or effect all throw in dev. Do not create memos or effects inside an effect's `apply` either.
9. Writes are staged until the next microtask. Use the updater form (`setCount((c) => c + 1)`) when writes can stack. Call `flush()` only in imperative code that must see the DOM right away, such as view transitions and focus.
10. A function stored in a signal must be wrapped: `setHandler(() => fn)`, `createSignal(() => fn)`.

## Lists and stores

11. Use `<For>`, not `.map()`, for reactive lists. Rows from the server are new objects on every refetch, so give them `keyed={(row) => row.id}`; otherwise every row is rebuilt. With a key function or `keyed={false}` the child gets an accessor (`row().name`); by default it gets the raw item.
12. Write stores by mutating the setter's draft. Writes outside a setter are ignored, `Map`, `Set` and `Date` inside a store are not tracked, and the setter callback must be synchronous.

## Async

13. Load data with `query` and `createMemo(() => getX(id()))`, read under `<Loading>` and `<Errored>`. Read every reactive input before the first `await`. Refresh after a mutation with `revalidate`.
14. `<Loading>` is for the first load; `isPending(() => x())` is for a refetch. Wrap only the part that reads the data.
15. A `busy` or `saving` signal around a submit handler is fine. Do not hand-roll loading and error signals for data that is read.

## DOM

16. `class`, not `className`; put conditional names in the array or object form. Style keys are CSS names, and numbers need a unit.
17. `onInput` fires per keystroke; `onChange` on a native element fires on commit. Never pass a setter straight to a native event. Passing one to our own components is fine when the callback receives a value.
18. Inputs do not rewind. Keep typed text in a signal written from `onInput`; binding only the committed value can erase what is being typed. To reject input, also write `e.currentTarget.value` back.
19. Ref callbacks run before the element is attached. Measure or focus in `onSettled`.

## This repo differs from the kit

- App-wide signals at module scope (`api.ts`, `pwa.ts`, `sync.ts`, `room/motion.ts`) are intentional. The kit forbids them mainly because a server would share them between requests.
- `solid2-kit check` is not a gate here. It mistakes generics such as `<A extends ...>`, Hono's `notFound()` and value callbacks for errors.

Keep the dev console free of `[CODE]` findings. Each code has a section in `node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md`.
