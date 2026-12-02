# AGENTS.md

Instructions for AI agents working in this repository. Read fully before writing code.

## Repository Layout

| Folder    | Project                           | Stack                                        |
| --------- | --------------------------------- | -------------------------------------------- |
| `mobile_app/` | Mobile app                        | Expo, React Native, TypeScript, Expo Router  |
| `web+backend/`    | Full-stack web app                | Next.js App Router, TypeScript               |

Each project has its own `package.json`, scripts, and tests. Run commands from inside the project you are changing. Never mix code or dependencies between them.

## The Three Rules

1. Code reads like plain English.
2. Never write comments.
3. Every function you add gets tests.

---

## Rule 1: Code Reads Like Plain English

Someone new should understand the code by reading it top to bottom. Names do the explaining.

- Functions start with a verb: `calculateOrderTotal`, `fetchUserProfile`.
- Variables name the full thing: `unpaidInvoices`, not `inv` or `list`.
- Booleans read as questions: `isLoggedIn`, `hasUnreadMessages`, `canEditPost`.
- Handlers are `handleSomething`; props that receive them are `onSomething`.
- No abbreviations (`button`, not `btn`). `id`, `url`, `api` are fine.
- No vague names: `data`, `info`, `item`, `temp`, `helper`, `util`, `manager`.
- Files are named after their contents: `OrderSummaryCard.tsx`, `useCurrentUser.ts`.
- Keep functions small and focused on one job. If describing it needs "and", split it.
- Use early returns so the main path is not nested.
- Replace magic numbers and strings with named constants.
- Move complex conditions into named variables or functions so `if` reads like a sentence.
- No clever one-liners, nested ternaries, or dense `reduce` chains.
- Never use `any`, non-null assertions (`!`), or casts to silence the compiler.

Bad:

```ts
function proc(o: any) {
  if (o.s === 1 && o.i.length > 0 && !o.c) {
    let t = 0;
    for (const x of o.i) t += x.p * x.q;
    return t > 50 ? t : t + 5;
  }
  return 0;
}
```

Good:

```ts
const FREE_SHIPPING_THRESHOLD = 50;
const STANDARD_SHIPPING_FEE = 5;

function calculateOrderTotal(order: Order): number {
  if (!canBeCharged(order)) {
    return 0;
  }

  const itemsTotal = sumItemPrices(order.items);
  const qualifiesForFreeShipping = itemsTotal > FREE_SHIPPING_THRESHOLD;

  return qualifiesForFreeShipping ? itemsTotal : itemsTotal + STANDARD_SHIPPING_FEE;
}
```

---

## Rule 2: No Comments

Do not write comments of any kind. If code needs a comment, rename, extract a function, or add a named constant instead.

This includes `//`, `/* */`, JSDoc/TSDoc, `TODO`/`FIXME`/`NOTE`, section banners, JSX comments (`{/* */}`), and commented-out code (delete it; version control remembers). It applies to tests, config, and styles too.

Leave existing comments alone unless the user asks to remove them. Do not add new ones.

If `eslint-disable` or `@ts-expect-error` seems unavoidable, fix the real problem. If that is impossible, ask the user first.

Self-check: if every comment were deleted from your change, nothing should be lost. There should be nothing to delete.

---

## Rule 3: Test Every Function You Add

Every function you add or meaningfully change needs tests in the same change. This covers utilities, hooks, components, screens, Server Actions, Route Handlers, services, validators, reducers, and formatters. A task is not done until its tests exist and pass.

Cover for each function:

1. The normal case
2. Edge cases (empty, zero, boundaries, very large values)
3. Invalid input and error paths
4. Every branch

How to write them:

- Name tests as plain sentences: `it("charges shipping when the order is below the free shipping threshold")`.
- Name the `describe` block after the function or component under test.
- Use Arrange, Act, Assert separated by blank lines, with no labels.
- Test behavior, not implementation: outputs, rendered content, visible side effects.
- Keep tests independent. No test relies on another.
- Mock only at the edges: network, database, device APIs, time, randomness.
- Build test data with small factories like `buildOrder()` and descriptive names like `cancelledOrder`.
- Place tests next to the code as `<fileName>.test.ts(x)`.

```ts
describe("calculateOrderTotal", () => {
  it("returns zero when the order has been cancelled", () => {
    const cancelledOrder = buildOrder({ isCancelled: true });

    const total = calculateOrderTotal(cancelledOrder);

    expect(total).toBe(0);
  });
});
```

---

## Project: `mobile/` (Expo)

- Strict TypeScript, functional components and hooks only.
- Expo Router for navigation. Screens in `app/`, UI in `components/`, hooks in `hooks/`, logic in `utils/` or `services/`.
- Keep screens thin. Logic belongs in hooks and utilities. API calls belong in `services/`.
- Use `StyleSheet.create` with shared theme constants. No inline magic numbers.
- Prefer `expo-*` libraries over third-party native modules.
- Handle loading, empty, and error states on every data screen.
- Respect safe areas, keyboard avoidance, and light and dark mode.
- Tests: `jest-expo` and `@testing-library/react-native`. Query by text or role, use `renderHook` for hooks, and mock `expo-*` APIs at the boundary. Use `testID` only as a last resort.
- Commands (from `mobile/`): `npm run lint`, `npm run typecheck`, `npm test`.

## Project: `web/` (Next.js full-stack)

- Strict TypeScript, App Router, Server Components by default. Add `"use client"` only for state, effects, or browser APIs.
- Routes in `app/`, shared UI in `components/`, backend logic in `server/` (services, data access, validation).
- Keep Route Handlers and Server Actions thin: read input, validate, call a service, return a result.
- Validate all incoming data with a schema (for example Zod). Never trust request input.
- All database access goes through one data layer. No inline queries in components or handlers.
- Read secrets through one typed environment module. Never expose server-only values to client code.
- Return consistent typed errors with correct HTTP status codes.
- Use `loading.tsx`, `error.tsx`, and `not-found.tsx`. Write semantic, accessible HTML.
- Tests: `vitest`, `@testing-library/react`, and `user-event`. Call services directly, call Route Handlers with a real `Request` and assert on the `Response`, call Server Actions with `FormData`, and use a test database or mocked data layer. Every schema needs valid and invalid input tests.
- Commands (from `web/`): `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

---

## Workflow

1. Decide which project the task belongs to and change only that one.
2. Read nearby code first and match its patterns and structure.
3. Write the code following Rules 1 and 2.
4. Write the tests following Rule 3.
5. Run lint, typecheck, and tests in that project. Fix every failure.
6. Confirm the change has no comments and no commented-out code.
7. Summarize what changed and which tests were added.

## Definition Of Done

- Code is clear without outside explanation.
- Zero comments in the change.
- Every added or changed function has passing tests.
- Lint, typecheck, and the full test suite pass.
- No unused code, unused imports, `console.log`, or dead files.
- No new dependency without a stated reason.

## Never

- Add comments, TODOs, or commented-out code.
- Leave a function untested.
- Skip, disable, or delete a failing test to get a green run.
- Put business logic in components, screens, Route Handlers, or Server Actions.
- Change code outside the task's scope.
- Commit secrets or `.env` files.