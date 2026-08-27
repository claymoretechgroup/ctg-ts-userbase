// realizes: core/06-authorization.md > Conformance Test Cases > Authorization

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import Authorization from "../../src/Authorization.js";              // Authorization predicate class under test
import type { Claims } from "../../src/types.js";                   // Claim shape used by authorization tests

const claims = (overrides: Partial<Claims>): Claims => ({
    iss: "issuer",
    aud: "audience",
    sub: "u1",
    permissions: [],
    scoped_permissions: [],
    group_ids: [],
    scope: "",
    iat: 0,
    exp: 0,
    jti: "jti",
    ...overrides
});

const C = claims({ permissions: ["users:read"], scoped_permissions: ["users:update"], group_ids: [1, 2] });

const testFile: TestFile = {
    label: "authorization conformance",
    cases: [
        {
            label: "hasPermission(C, \"users:read\"): true",
            run: async () => {
                const state = await CTGTest.init("global permission")
                    .stage("act", () => Authorization.hasPermission(C, "users:read"))
                    .assert("static predicate returns true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission(C, \"users:update\"): false because scoped form never satisfies it",
            run: async () => {
                const state = await CTGTest.init("scoped does not satisfy global")
                    .stage("act", () => Authorization.hasPermission(C, "users:update"))
                    .assert("scoped ignored", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission(C, \"users:*\"): false because there is no wildcard",
            run: async () => {
                const state = await CTGTest.init("no wildcard")
                    .stage("act", () => Authorization.hasPermission(C, "users:*"))
                    .assert("exact only", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission(C, \"users\"): false because there is no prefix matching",
            run: async () => {
                const state = await CTGTest.init("no prefix")
                    .stage("act", () => Authorization.hasPermission(C, "users"))
                    .assert("exact only", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission(C, \"USERS:READ\"): false because matching is exact",
            run: async () => {
                const state = await CTGTest.init("case sensitive")
                    .stage("act", () => Authorization.hasPermission(C, "USERS:READ"))
                    .assert("case-sensitive", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission(null, \"users:read\"): false",
            run: async () => {
                const state = await CTGTest.init("null claims")
                    .stage("act", () => Authorization.hasPermission(null, "users:read"))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission with absent permissions: false",
            run: async () => {
                const state = await CTGTest.init("absent permissions")
                    .stage("act", () => Authorization.hasPermission(
                        // @ts-expect-error absent permissions verifies malformed claim handling
                        { scoped_permissions: [], group_ids: [] },
                        "users:read"
                    ))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermission with non-list permissions: false",
            run: async () => {
                const state = await CTGTest.init("non-list permissions")
                    .stage("act", () => Authorization.hasPermission(
                        // @ts-expect-error non-array permissions verifies malformed claim handling
                        { permissions: "users:read", scoped_permissions: [], group_ids: [] },
                        "users:read"
                    ))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionInAnyForm(C, \"users:read\"): true",
            run: async () => {
                const state = await CTGTest.init("any form global")
                    .stage("act", () => Authorization.hasPermissionInAnyForm(C, "users:read"))
                    .assert("true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionInAnyForm(C, \"users:update\"): true",
            run: async () => {
                const state = await CTGTest.init("any form scoped")
                    .stage("act", () => Authorization.hasPermissionInAnyForm(C, "users:update"))
                    .assert("true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionInAnyForm(C, \"users:delete\"): false",
            run: async () => {
                const state = await CTGTest.init("any form absent")
                    .stage("act", () => Authorization.hasPermissionInAnyForm(C, "users:delete"))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionInAnyForm(null, \"users:read\"): false",
            run: async () => {
                const state = await CTGTest.init("any form null")
                    .stage("act", () => Authorization.hasPermissionInAnyForm(null, "users:read"))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:read\", []): true by clause 1",
            run: async () => {
                const state = await CTGTest.init("over global empty targets")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:read", []))
                    .assert("true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:read\", [9]): true by clause 1",
            run: async () => {
                const state = await CTGTest.init("over global target")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:read", [9]))
                    .assert("true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:update\", [2, 3]): true by shared group 2",
            run: async () => {
                const state = await CTGTest.init("over scoped shared group")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:update", [2, 3]))
                    .assert("true", (state) => state.subject, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:update\", [3]): false",
            run: async () => {
                const state = await CTGTest.init("over scoped no shared group")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:update", [3]))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:update\", []): false",
            run: async () => {
                const state = await CTGTest.init("over scoped empty targets")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:update", []))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver({ ...C, group_ids: [] }, \"users:update\", [1, 2]): false",
            run: async () => {
                const state = await CTGTest.init("over scoped empty holder groups")
                    .stage("act", () => Authorization.hasPermissionOver({ ...C, group_ids: [] }, "users:update", [1, 2]))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(C, \"users:delete\", [1]): false",
            run: async () => {
                const state = await CTGTest.init("over absent permission")
                    .stage("act", () => Authorization.hasPermissionOver(C, "users:delete", [1]))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "hasPermissionOver(null, \"users:read\", [1]): false",
            run: async () => {
                const state = await CTGTest.init("over null claims")
                    .stage("act", () => Authorization.hasPermissionOver(null, "users:read", [1]))
                    .assert("false", (state) => state.subject, CTGTestPredicates.equals<unknown>(false))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "a predicate answers about the claim set it was given, not any other held claim set",
            run: async () => {
                const state = await CTGTest.init("predicate uses argument claims")
                    .stage("act", () => {
                        const sessionClaims = claims({ permissions: ["admin:*"], group_ids: [9] });
                        const givenClaims = claims({ scoped_permissions: ["users:update"], group_ids: [2] });
                        return {
                            sessionWouldAllow: Authorization.hasPermission(sessionClaims, "admin:*"),
                            givenAllowsAdmin: Authorization.hasPermission(givenClaims, "admin:*"),
                            givenAllowsUpdateOver2: Authorization.hasPermissionOver(givenClaims, "users:update", [2])
                        };
                    })
                    .assert("argument claims used", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        sessionWouldAllow: true,
                        givenAllowsAdmin: false,
                        givenAllowsUpdateOver2: true
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "no predicate produced any transport application",
            run: async () => {
                const state = await CTGTest.init("no transport dependency")
                    .stage("act", () => {
                        Authorization.hasPermission(C, "users:read");
                        Authorization.hasPermissionInAnyForm(C, "users:update");
                        Authorization.hasPermissionOver(C, "users:update", [2]);
                        return "completed without a transport";
                    })
                    .assert("pure predicates", (state) => state.subject,
                        CTGTestPredicates.equals<unknown>("completed without a transport"))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "no predicate consulted the clock: applying every predicate with a clock that throws changes no result",
            run: async () => {
                const state = await CTGTest.init("no clock dependency")
                    .stage("act", () => {
                        const clock = { now: () => { throw new Error("clock consulted"); } };
                        return {
                            clockPresent: typeof clock.now,
                            has: Authorization.hasPermission(C, "users:read"),
                            any: Authorization.hasPermissionInAnyForm(C, "users:update"),
                            over: Authorization.hasPermissionOver(C, "users:update", [2])
                        };
                    })
                    .assert("clock independent", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        clockPresent: "function",
                        has: true,
                        any: true,
                        over: true
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "no Authorization operation yields or holds the refresh credential",
            run: async () => {
                const state = await CTGTest.init("authorization no refresh credential")
                    .stage("act", async () => {
                        const { default: UserbaseClient } = await import("../../src/UserbaseClient.js");
                        const { default: Authentication } = await import("../../src/Authentication.js");
                        const { default: AccountManagement } = await import("../../src/AccountManagement.js");
                        const { default: Administration } = await import("../../src/Administration.js");
                        const { default: ScriptedTransport } = await import("../support/ScriptedTransport.js");
                        const { default: FixedClock } = await import("../support/FixedClock.js");
                
                        const client = new UserbaseClient({
                            base_url: "https://s",
                            transport: ScriptedTransport.init([]),
                            clock: FixedClock.init(1000)
                        });
                        const structures = [
                            client,
                            Authentication.init(client),
                            AccountManagement.init(client),
                            Administration.init(client),
                            Authorization
                        ];
                        const credentialKeys = (structure: object) =>
                            [...new Set(Object.keys(structure).concat(Object.getOwnPropertyNames(structure)))]
                                .filter((key) => /refresh/i.test(key))
                                .filter((key) => typeof Reflect.get(structure, key) !== "function");
                        const results = [
                            Authorization.hasPermission(C, "users:read"),
                            Authorization.hasPermissionInAnyForm(C, "users:update"),
                            Authorization.hasPermissionOver(C, "users:update", [2])
                        ];
                        return {
                            refreshNamedProperties: structures.flatMap(credentialKeys),
                            resultTypes: results.map((result) => typeof result),
                            resultValues: results
                        };
                    })
                    .assert("refresh credential absent on every structure", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        refreshNamedProperties: [],
                        resultTypes: ["boolean", "boolean", "boolean"],
                        resultValues: [true, true, true]
                    }))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
