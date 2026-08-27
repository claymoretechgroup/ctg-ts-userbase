# ctg-ts-userbase - Package Specification

**Realizes:** the core half of the `js-userbase` design set: `concepts.md`, `core/`, and the consumed endpoint contracts.
**Target:** TypeScript, ES2022, NodeNext ESM, browser-capable runtime source, Node/Vitest test execution, generated output in `dist/`.
**Code Style:** `/home/mastergray/aleph-null-media/prompts/typescript-code-style.md`.
**Out of Scope:** React presentation, browser credential-lifecycle tests, and the workbench. Those belong to `ctg-react-userbase` or later integration work.

## Public Surface

Root package export `.` resolves to `dist/index.js` and `dist/index.d.ts`, built from `src/index.ts`.

`src/index.ts` exports:

- `UserbaseClient`
- `UserbaseError`
- `Authentication`
- `AccountManagement`
- `Administration`
- `Authorization`
- all public core value and argument types, including `UserbaseSession`

There is no `CTGUserbaseUtil` export. Production construction uses private platform defaults inside `UserbaseClient`.

## Realization Map

| Design Structure | TypeScript Realization | Module | Notes |
|---|---|---|---|
| public core types | exported interfaces and aliases | `src/types.ts` | Includes `UserbaseSession`, the renamed realization of design `SessionState`. |
| `client` | `UserbaseClient` | `src/UserbaseClient.ts` | Owns session state, request primitive, renewal, transport, and clock. |
| `ClientError` | `UserbaseError` | `src/UserbaseError.ts` | Extends `Error`; keeps the same public error type/code table. |
| `Transport` | structural object with `send` | construction value | Optional in `Config`; absent binds the platform fetch transport. |
| `Clock` | structural object with `now` | construction value | Optional in `Config`; absent binds the platform clock. |
| `Authentication(client)` | `new Authentication(client)` / `Authentication.init(client)` | `src/Authentication.ts` | Service-backed operation group over one client. |
| `AccountManagement(client)` | `new AccountManagement(client)` / `AccountManagement.init(client)` | `src/AccountManagement.ts` | Service-backed operation group over one client. |
| `Administration(client)` | `new Administration(client)` / `Administration.init(client)` | `src/Administration.ts` | Service-backed operation group over one client. |
| `Authorization` | static methods on `Authorization` | `src/Authorization.ts` | No constructor use and no `init`; pure predicates over supplied claims. |
| test transport | `ScriptedTransport` | `tests/support/ScriptedTransport.ts` | Ordered request script and request log. |
| test clock | `FixedClock` | `tests/support/FixedClock.ts` | Mutable deterministic timestamp provider. |

## Construction

`new UserbaseClient(config)` is synchronous. It performs no request, reads no store, strips one trailing slash from `base_url`, and starts with:

```typescript
{ access_token: null, claims: null }
```

Construction rules:

| Input | Result |
|---|---|
| `transport` absent | bind private fetch-backed platform transport |
| `transport` present but not conforming | throw `CONFIGURATION_INVALID`, `details: { field: "transport" }` |
| `clock` absent | bind private `Math.floor(Date.now() / 1000)` platform clock |
| `clock` present but not conforming | throw `CONFIGURATION_INVALID`, `details: { field: "clock" }` |
| `base_url` absent | use `""` |
| `base_url` present but not a string | throw `CONFIGURATION_INVALID`, `details: { field: "base_url" }` |

The private platform transport maps the package `Request` shape to `fetch` field-for-field and returns raw response text for every HTTP status. HTTP non-success statuses are not transport rejections.

## Session and Requests

`UserbaseClient.request` owns URL construction, query omission of `undefined`, JSON body encoding, bearer credential selection, response decoding, failure classification, and single-flight renewal. `Authentication`, `AccountManagement`, `Administration`, and application-defined operation groups all use that same primitive.

`session()` returns the two-property `UserbaseSession` shape defensively. `subscribe(listener)` notifies listeners after every session mutation in registration order and returns an idempotent unsubscribe operation. `isSessionActive()` checks only held claims and the bound clock; it performs no request and does not renew.

`decodeClaims(access_token)` decodes the unsigned JWT claim segment for presentation use only. It does not verify signature, issuer, audience, algorithm, key, scope, or time window.

## Authorization

Authorization is a static singleton surface:

```typescript
Authorization.hasPermission(claims, permission);
Authorization.hasPermissionInAnyForm(claims, permission);
Authorization.hasPermissionOver(claims, permission, targetGroupIds);
```

The predicates inspect only the claim set they are given. Missing or malformed permission and group lists are treated as empty and grant nothing. There is no `new Authorization()` usage, no `Authorization.init()`, and no `authorization` property on `UserbaseClient`.

## Errors

`UserbaseError` keeps the original stable error table:

| Type | Code |
|---|---:|
| `TRANSPORT_FAILED` | 1000 |
| `RESPONSE_NOT_JSON` | 1001 |
| `MALFORMED_RESPONSE` | 1002 |
| `UNEXPECTED_STATUS` | 1003 |
| `AUTHENTICATION_REQUIRED` | 2000 |
| `TOKEN_UNREADABLE` | 2001 |
| `PARAMETER_REJECTED` | 3000 |
| `SERVICE_ERROR` | 3001 |
| `CONFIGURATION_INVALID` | 4000 |

The constructor accepts a known type name or code and resolves the other. Unknown values throw the platform argument error immediately. `lookup` resolves in either direction.

## Tests

The migrated suites are:

- `tests/api`: scripted conformance tests, run by `npm run test:api`
- `tests/live`: consumed-contract tests, run by `npm run test:live`
- `tests/support`: test doubles and live helper utilities

Live tests default to `../php/ctg-php-userbase/staging/data/seed-output.json` relative to the repository root and skip when the fixture is absent. React and browser suites are intentionally not present in this package.
