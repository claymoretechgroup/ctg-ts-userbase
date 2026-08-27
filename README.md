# ctg-ts-userbase

`ctg-ts-userbase` is the core TypeScript client layer for the CTG userbase API. It provides one session client, three service-backed operation categories, static authorization predicates, public value types, and no React code. The React presentation layer belongs in `ctg-react-userbase`.

## Features

* **One session client**: `UserbaseClient` owns session state, the shared request primitive, reactive single-flight renewal, and the declared transport and clock operations.
* **Production defaults**: `new UserbaseClient({ base_url: "" })` binds the platform fetch transport and `Math.floor(Date.now() / 1000)` clock. Tests can still substitute scripted transport and fixed clock values.
* **Categories applied, not attached**: `Authentication`, `AccountManagement`, and `Administration` are constructed over a client with `Category.init(client)`. The client has no category properties.
* **Static authorization**: `Authorization.hasPermission`, `Authorization.hasPermissionInAnyForm`, and `Authorization.hasPermissionOver` evaluate supplied claims only. They are advisory predicates; the service remains the enforcer.
* **Zero runtime dependencies**: strict TypeScript emits JavaScript and declarations to `dist/`.

## Install

```bash
npm install claymoretechgroup/ctg-ts-userbase
```

## Example

```typescript
import { Authentication, UserbaseClient } from "ctg-ts-userbase";

const client = new UserbaseClient({
    base_url: "",
});

const auth = Authentication.init(client);
const result = await auth.login({ email, password });

if (result.mfa_required === true) {
    // MFAChallenge branch: hand result.mfa_token to the second-factor flow.
} else {
    // Authenticated branch: client.session() now holds the access token and claims.
}
```

## Layout

```text
src/           core client, categories, errors, authorization, and public types
tests/api/     scripted conformance suite
tests/live/    consumed-contract suite against live staging
tests/support/ test doubles and live-test support utilities
docs/spec.md   package-specific realization notes
dist/          generated build output
```

The language-agnostic design documents live in the shared `design-docs/js-userbase/` tree.

## Testing

```bash
npm run check:types
npm run build
npm run test:api
npm run test:live
```

`test:live` expects the `ctg-php-userbase` staging stack to be running and seeded. By default the live tests read `../php/ctg-php-userbase/staging/data/seed-output.json` relative to this repository.

## TODO

Remaining core work from `design-docs/js-userbase/ROADMAP.md`:

- [ ] **Phase 3 - AccountManagement**: live suite coverage for `endpoints/03`.
- [ ] **Phase 4 - Administration**: live suite coverage for `endpoints/04`, including bootstrap acceptance cases.
- [ ] Move the spec's service pin forward when `ctg-php-userbase` publishes the wire-discriminant fix.
- [ ] Usage guides beyond this README; 1.0 versioning decision once all core phases gate green.

## License

MIT
