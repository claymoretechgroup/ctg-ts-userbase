// realizes: core/02-client.md > Conformance Test Cases > `isSessionActive`

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import UserbaseClient from "../../src/UserbaseClient.js";              // Client under conformance test
import Authentication from "../../src/Authentication.js";            // Authentication operation group under test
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

const clientWithClaims = async (claims: TestClaims & { exp: number }, now: number) => {
    const token = tokenFor(claims);
    const transport = ScriptedTransport.init([
        { response: success({ mfa_required: false, user: profile, access_token: token, access_expires_at: claims.exp }) }
    ]);
    const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(now) });
    await Authentication.init(client).login({ email: "a@example.test", password: "p" });
    return { client, transport };
};

const testFile: TestFile = {
    label: "core client isSessionActive conformance",
    cases: [
        {
            label: "claims null returns false and performs no request",
            run: async () => {
                const state = await CTGTest.init("inactive without claims")
                    .stage("act", () => {
                        const transport = ScriptedTransport.init([]);
                        const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(1000) });
                        return { active: client.isSessionActive(), count: transport.requests().length };
                    })
                    .assert("inactive and no transport", (state) => state.subject,
                        CTGTestPredicates.equals<unknown>({ active: false, count: 0 }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "claims.exp 2000 and clock now 1999 returns true",
            run: async () => {
                const state = await CTGTest.init("active before exp")
                    .stage("act", async () => {
                        const { client } = await clientWithClaims({ sub: "u1", exp: 2000 }, 1999);
                        return client.isSessionActive();
                    })
                    .assert("active", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "claims.exp 2000 and clock now 2000 returns false",
            run: async () => {
                const state = await CTGTest.init("inactive at exp")
                    .stage("act", async () => {
                        const { client } = await clientWithClaims({ sub: "u1", exp: 2000 }, 2000);
                        return client.isSessionActive();
                    })
                    .assert("inactive", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "claims.exp 2000 and clock now 2001 returns false and performs no renewal request",
            run: async () => {
                const state = await CTGTest.init("inactive after exp no renewal")
                    .stage("act", async () => {
                        const { client, transport } = await clientWithClaims({ sub: "u1", exp: 2000 }, 2001);
                        const before = transport.requests().length;
                        return { active: client.isSessionActive(), extraRequests: transport.requests().length - before };
                    })
                    .assert("inactive and no extra transport", (state) => state.subject,
                        CTGTestPredicates.equals<unknown>({ active: false, extraRequests: 0 }))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
