// realizes: core/02-client.md > Conformance Test Cases > Construction

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import UserbaseClient from "../../src/UserbaseClient.js";              // Client under conformance test
import AccountManagement from "../../src/AccountManagement.js";      // Account-management operation group under test
import Authentication from "../../src/Authentication.js";            // Authentication operation group under test
import ScriptedTransport from "../support/ScriptedTransport.js";    // Deterministic transport test double
import FixedClock from "../support/FixedClock.js";                  // Deterministic clock test double

const success = (result: unknown) => ({
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: true, result })
});

const errorFrom = (fn: () => unknown): TestErrorShape | null => {
    try {
        fn();
        return null;
    } catch (error) {
        return error as TestErrorShape;
    }
};

const tokenFor = (claims: TestClaims) => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${encode({ alg: "none" })}.${encode(claims)}.signature`;
};

const claims = { sub: "u1", exp: 2000 };
const profile = { id: "u1", email: "a@example.test", name: null, roles: [], group_ids: [], totp_enabled: false, email_verified: true };

const testFile: TestFile = {
    label: "core client construction conformance",
    cases: [
        {
            label: "constructor with base_url, transport, and clock returns a client and performs no request",
            run: async () => {
                const state = await CTGTest.init("constructor accepted")
                    .stage("construct", () => {
                        const transport = ScriptedTransport.init([]);
                        const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(1000) });
                        return { client, transport };
                    })
                    .assert("client shape and zero requests", (state) => ({
                        hasClient: state.subject.client instanceof UserbaseClient,
                        requestCount: state.subject.transport.requests().length
                    }), CTGTestPredicates.equals<unknown>({ hasClient: true, requestCount: 0 }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor without transport returns a platform-bound client and performs no request",
            run: async () => {
                const state = await CTGTest.init("constructor defaults transport")
                    .stage("construct", () => {
                        const client = new UserbaseClient({ base_url: "https://s", clock: FixedClock.init(1000) });
                        return {
                            hasClient: client instanceof UserbaseClient,
                            session: client.session()
                        };
                    })
                    .assert("client constructed with empty session", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        hasClient: true,
                        session: { access_token: null, claims: null }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor without clock returns a platform-bound client",
            run: async () => {
                const state = await CTGTest.init("constructor defaults clock")
                    .stage("construct", () => {
                        const transport = ScriptedTransport.init([]);
                        const client = new UserbaseClient({ base_url: "https://s", transport });
                        return {
                            hasClient: client instanceof UserbaseClient,
                            requestCount: transport.requests().length
                        };
                    })
                    .assert("client constructed with zero requests", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        hasClient: true,
                        requestCount: 0
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor with non-Transport transport is rejected with CONFIGURATION_INVALID for transport",
            run: async () => {
                const state = await CTGTest.init("constructor invalid transport")
                    .stage("construct", () => errorFrom(() => new UserbaseClient({
                        base_url: "https://s",
                        // @ts-expect-error malformed transport verifies configuration validation
                        transport: 7,
                        clock: FixedClock.init(1000)
                    })))
                    .assert("transport field error", (state) => ({
                        type: state.subject?.type,
                        field: state.subject?.details?.field
                    }), CTGTestPredicates.equals<unknown>({ type: "CONFIGURATION_INVALID", field: "transport" }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor with non-Clock clock is rejected with CONFIGURATION_INVALID for clock",
            run: async () => {
                const state = await CTGTest.init("constructor invalid clock")
                    .stage("construct", () => errorFrom(() => new UserbaseClient({
                        base_url: "https://s",
                        transport: ScriptedTransport.init([]),
                        // @ts-expect-error malformed clock verifies configuration validation
                        clock: 7
                    })))
                    .assert("clock field error", (state) => ({
                        type: state.subject?.type,
                        field: state.subject?.details?.field
                    }), CTGTestPredicates.equals<unknown>({ type: "CONFIGURATION_INVALID", field: "clock" }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor with non-string base_url is rejected with CONFIGURATION_INVALID for base_url",
            run: async () => {
                const state = await CTGTest.init("constructor invalid base_url")
                    .stage("construct", () => errorFrom(() => new UserbaseClient({
                        // @ts-expect-error non-string base_url verifies configuration validation
                        base_url: 7,
                        transport: ScriptedTransport.init([]),
                        clock: FixedClock.init(1000)
                    })))
                    .assert("base_url field error", (state) => ({
                        type: state.subject?.type,
                        field: state.subject?.details?.field
                    }), CTGTestPredicates.equals<unknown>({ type: "CONFIGURATION_INVALID", field: "base_url" }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor without base_url is accepted and a later getProfile request uses /me",
            run: async () => {
                const state = await CTGTest.init("constructor default base_url")
                    .stage("arrange and act", async () => {
                        const transport = ScriptedTransport.init([
                            { response: success(profile) }
                        ]);
                        const client = new UserbaseClient({ transport, clock: FixedClock.init(1000) });
                        await AccountManagement.init(client).getProfile();
                        return transport.requestAt(0).url;
                    })
                    .assert("url is path only", (state) => state.subject, CTGTestPredicates.equals<unknown>("/me"))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "constructor strips trailing slash before a later getProfile request",
            run: async () => {
                const state = await CTGTest.init("constructor strips slash")
                    .stage("arrange and act", async () => {
                        const transport = ScriptedTransport.init([
                            { response: success(profile) }
                        ]);
                        const client = new UserbaseClient({ base_url: "https://s/", transport, clock: FixedClock.init(1000) });
                        await AccountManagement.init(client).getProfile();
                        return transport.requestAt(0).url;
                    })
                    .assert("url has one slash before /me", (state) => state.subject, CTGTestPredicates.equals<unknown>("https://s/me"))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "client constructed after another client completed login starts with empty session",
            run: async () => {
                const state = await CTGTest.init("constructor no persistence")
                    .stage("login first client then construct second", async () => {
                        const token = tokenFor(claims);
                        const transport = ScriptedTransport.init([
                            { response: success({ mfa_required: false, user: profile, access_token: token, access_expires_at: 2000 }) }
                        ]);
                        const clock = FixedClock.init(1000);
                        const clientA = new UserbaseClient({ base_url: "https://s", transport, clock });
                        await Authentication.init(clientA).login({ email: "a@example.test", password: "p" });
                        const clientB = new UserbaseClient({ base_url: "https://s", transport: ScriptedTransport.init([]), clock });
                        return clientB.session();
                    })
                    .assert("second client session empty", (state) => state.subject, CTGTestPredicates.equals<unknown>({ access_token: null, claims: null }))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
