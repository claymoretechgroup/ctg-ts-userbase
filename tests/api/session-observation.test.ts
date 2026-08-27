// realizes: core/02-client.md > Conformance Test Cases > Session State and Subscription

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import UserbaseClient from "../../src/UserbaseClient.js";              // Client under conformance test
import Authentication from "../../src/Authentication.js";            // Authentication operation group under test
import type {
    Claims,                         // Claim shape used to seed session state
    UserbaseSession,                // Session shape observed by listeners
} from "../../src/types.js";
import ScriptedTransport from "../support/ScriptedTransport.js";    // Deterministic transport test double
import FixedClock from "../support/FixedClock.js";                  // Deterministic clock test double

const success = (result: unknown) => ({
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: true, result })
});

const tokenFor = (claims: TestClaims) => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${encode({ alg: "none" })}.${encode(claims)}.signature`;
};

const profile = { id: "u1", email: "a@example.test", name: null, roles: [], group_ids: [], totp_enabled: false, email_verified: true };
const claims = { sub: "u1", exp: 2000 };
const changedClaims: Claims = {
    iss: "issuer",
    aud: "audience",
    sub: "changed",
    permissions: [],
    scoped_permissions: [],
    group_ids: [],
    scope: "",
    iat: 0,
    exp: 2000,
    jti: "changed"
};

const makeClient = (script: TestScriptEntry[]) => {
    const transport = ScriptedTransport.init(script);
    const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(1000) });
    return { client, transport, auth: Authentication.init(client) };
};

const authenticatedResult = (accessToken: string) => ({
    mfa_required: false,
    user: profile,
    access_token: accessToken,
    access_expires_at: 2000
});

const testFile: TestFile = {
    label: "core client session observation conformance",
    cases: [
        {
            label: "on a new client session() is empty",
            run: async () => {
                const state = await CTGTest.init("new session empty")
                    .stage("construct", () => makeClient([]).client.session())
                    .assert("empty session", (state) => state.subject, CTGTestPredicates.equals<unknown>({ access_token: null, claims: null }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "session() has exactly access_token and claims properties as the absence case for the refresh credential",
            run: async () => {
                const state = await CTGTest.init("session surface")
                    .stage("construct", () => Object.keys(makeClient([]).client.session()).sort())
                    .assert("two properties", (state) => state.subject, CTGTestPredicates.equals<unknown>(["access_token", "claims"]))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "changing the value returned by session() does not change a later session()",
            run: async () => {
                const state = await CTGTest.init("session immutable from outside")
                    .stage("mutate returned value", () => {
                        const client = makeClient([]).client;
                        const returned = client.session();
                        try {
                            returned.access_token = "changed";
                            returned.claims = changedClaims;
                        } catch {
                            // A frozen return value is also conforming.
                        }
                        return client.session();
                    })
                    .assert("later session unchanged", (state) => state.subject, CTGTestPredicates.equals<unknown>({ access_token: null, claims: null }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "subscribe(L) then successful login applies L once with the new session state",
            run: async () => {
                const state = await CTGTest.init("subscribe login")
                    .stage("act", async () => {
                        const token = tokenFor(claims);
                        const seen: UserbaseSession[] = [];
                        const { client, auth } = makeClient([
                            { response: success(authenticatedResult(token)) }
                        ]);
                        client.subscribe((session) => seen.push(session));
                        await auth.login({ email: "a@example.test", password: "p" });
                        return { count: seen.length, session: seen[0] };
                    })
                    .assert("listener saw login session", (state) => ({
                        count: state.subject.count,
                        access_token: state.subject.session?.access_token,
                        claims: state.subject.session?.claims
                    }), CTGTestPredicates.equals<unknown>({ count: 1, access_token: tokenFor(claims), claims }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "two subscribers are applied in registration order",
            run: async () => {
                const state = await CTGTest.init("subscriber order")
                    .stage("act", async () => {
                        const events: string[] = [];
                        const { client, auth } = makeClient([
                            { response: success(authenticatedResult(tokenFor(claims))) }
                        ]);
                        client.subscribe(() => events.push("first"));
                        client.subscribe(() => events.push("second"));
                        await auth.login({ email: "a@example.test", password: "p" });
                        return events;
                    })
                    .assert("registration order", (state) => state.subject, CTGTestPredicates.equals<unknown>(["first", "second"]))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "subscribe(L), unsubscribe(), then successful login does not apply L",
            run: async () => {
                const state = await CTGTest.init("unsubscribe before login")
                    .stage("act", async () => {
                        let count = 0;
                        const { client, auth } = makeClient([
                            { response: success(authenticatedResult(tokenFor(claims))) }
                        ]);
                        const unsubscribe = client.subscribe(() => { count += 1; });
                        unsubscribe();
                        await auth.login({ email: "a@example.test", password: "p" });
                        return count;
                    })
                    .assert("listener not called", (state) => state.subject, CTGTestPredicates.equals<unknown>(0))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "unsubscribe() applied twice raises no error",
            run: async () => {
                const state = await CTGTest.init("unsubscribe idempotent")
                    .stage("act", () => {
                        const { client } = makeClient([]);
                        const unsubscribe = client.subscribe(() => {});
                        unsubscribe();
                        unsubscribe();
                        return true;
                    })
                    .assert("completed", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "two successive refreshes returning identical claim values apply the listener twice",
            run: async () => {
                const state = await CTGTest.init("equal refresh notifications")
                    .stage("act", async () => {
                        const token = tokenFor(claims);
                        const seen: UserbaseSession[] = [];
                        const { client, auth } = makeClient([
                            { response: success(authenticatedResult(token)) },
                            { response: success(authenticatedResult(token)) }
                        ]);
                        client.subscribe((session) => seen.push(session));
                        await auth.refresh();
                        await auth.refresh();
                        return seen.map((session) => session.claims);
                    })
                    .assert("two notifications", (state) => state.subject, CTGTestPredicates.equals<unknown>([claims, claims]))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
