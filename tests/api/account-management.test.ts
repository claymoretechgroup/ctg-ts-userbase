// realizes: core/04-account-management.md > Conformance Test Cases > Account Management

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import UserbaseClient from "../../src/UserbaseClient.js";              // Client under conformance test
import Authentication from "../../src/Authentication.js";            // Authentication operation group under test
import AccountManagement from "../../src/AccountManagement.js";      // Account-management operation group under test
import ScriptedTransport from "../support/ScriptedTransport.js";    // Deterministic transport test double
import FixedClock from "../support/FixedClock.js";                  // Deterministic clock test double

const success = (result: unknown, status = 200) => ({
    status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: true, result })
});

const failure = (status: number, result: unknown) => ({
    status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: false, result })
});

const noContent = () => ({
    status: 204,
    headers: {},
    body: ""
});

const tokenFor = (claims: TestClaims) => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${encode({ alg: "none" })}.${encode(claims)}.signature`;
};

const profile = { id: "u1", email: "a@example.test", name: null, roles: [], group_ids: [], totp_enabled: false, email_verified: true };
const updatedProfile = { ...profile, name: "A" };
const claims = { sub: "u1", exp: 3000 };
const token = tokenFor(claims);

const authenticated = {
    mfa_required: false,
    user: profile,
    access_token: token,
    access_expires_at: 3000
};

const sessions = [
    { id: "s1", ip: "127.0.0.1", user_agent: "UA", created_at: 1000, last_used_at: 1100, current: true }
];

const makeClient = (script: TestScriptEntry[]) => {
    const transport = ScriptedTransport.init(script);
    const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(1000) });
    return { client, transport, auth: Authentication.init(client), account: AccountManagement.init(client) };
};

const makeSeededClient = async (script: TestScriptEntry[]) => {
    const setup = makeClient([
        { response: success(authenticated) },
        ...script
    ]);
    await setup.auth.login({ email: "a@example.test", password: "p" });
    return setup;
};

const rejectValue = async (promise: TestPromise): Promise<TestErrorShape | null> => {
    try {
        await promise;
        return null;
    } catch (error) {
        return error as TestErrorShape;
    }
};

const afterSeed = (transport: TestScriptedTransport) => transport.requests().slice(1);

const testFile: TestFile = {
    label: "account management conformance",
    cases: [
        {
            label: "getProfile succeeding returns the profile and leaves session state unchanged",
            run: async () => {
                const state = await CTGTest.init("account get profile")
                    .stage("act", async () => {
                        const { client, account } = await makeSeededClient([
                            { response: success(profile) }
                        ]);
                        const result = await account.getProfile();
                        return { result, session: client.session() };
                    })
                    .assert("profile read", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: profile,
                        session: { access_token: token, claims }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "listSessions succeeding returns the list of summaries",
            run: async () => {
                const state = await CTGTest.init("account list sessions")
                    .stage("act", async () => {
                        const { account } = await makeSeededClient([
                            { response: success(sessions) }
                        ]);
                        return await account.listSessions();
                    })
                    .assert("sessions returned", (state) => state.subject, CTGTestPredicates.equals<unknown>(sessions))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "revokeSession({ id }) answered 204 returns VOID",
            run: async () => {
                const state = await CTGTest.init("account revoke session")
                    .stage("act", async () => {
                        const { account, transport } = await makeSeededClient([
                            { response: noContent() }
                        ]);
                        const result = await account.revokeSession({ id: "s1" });
                        const request = transport.requestAt(1);
                        return {
                            result,
                            request: {
                                method: request.method,
                                url: request.url,
                                authorization: request.headers?.Authorization,
                                body: request.body
                            }
                        };
                    })
                    .assert("void revoke", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: undefined,
                        request: {
                            method: "DELETE",
                            url: "https://s/me/session?id=s1",
                            authorization: `Bearer ${token}`,
                            body: null
                        }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "revokeOtherSessions succeeding returns revoked count and leaves session state unchanged",
            run: async () => {
                const state = await CTGTest.init("account revoke other sessions")
                    .stage("act", async () => {
                        const { client, account } = await makeSeededClient([
                            { response: success({ status: "revoked", count: 2 }) }
                        ]);
                        const result = await account.revokeOtherSessions();
                        return { result, session: client.session() };
                    })
                    .assert("other sessions revoked", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: { status: "revoked", count: 2 },
                        session: { access_token: token, claims }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "confirmEmailChange({ token }) while a session is held carries no authorization and leaves session unchanged",
            run: async () => {
                const state = await CTGTest.init("account confirm email change")
                    .stage("act", async () => {
                        const { client, account, transport } = await makeSeededClient([
                            { response: success(updatedProfile) }
                        ]);
                        const result = await account.confirmEmailChange({ token: "email-token" });
                        const request = transport.requestAt(1);
                        return {
                            result,
                            authorization: request.headers?.Authorization,
                            body: request.body,
                            session: client.session()
                        };
                    })
                    .assert("email token credential", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: updatedProfile,
                        authorization: undefined,
                        body: JSON.stringify({ token: "email-token" }),
                        session: { access_token: token, claims }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "revertEmailChange({ token }) carries no authorization and leaves session unchanged",
            run: async () => {
                const state = await CTGTest.init("account revert email change")
                    .stage("act", async () => {
                        const { client, account, transport } = await makeSeededClient([
                            { response: success({ status: "reverted" }) }
                        ]);
                        const result = await account.revertEmailChange({ token: "revert-token" });
                        const request = transport.requestAt(1);
                        return {
                            result,
                            authorization: request.headers?.Authorization,
                            body: request.body,
                            session: client.session()
                        };
                    })
                    .assert("revert token credential", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: { status: "reverted" },
                        authorization: undefined,
                        body: JSON.stringify({ token: "revert-token" }),
                        session: { access_token: token, claims }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "changePassword answered 422 PASSWORD_POLICY_VIOLATION surfaces SERVICE_ERROR details.failed",
            run: async () => {
                const state = await CTGTest.init("account change password policy")
                    .stage("act", async () => {
                        const { account } = await makeSeededClient([
                            {
                                response: failure(422, {
                                    type: "PASSWORD_POLICY_VIOLATION",
                                    message: "Password policy violation",
                                    details: { failed: ["length"] }
                                })
                            }
                        ]);
                        const error = await rejectValue(account.changePassword({
                            current_password: "old",
                            new_password: "short"
                        }));
                        return {
                            type: error?.type,
                            service_type: error?.service_type,
                            details: error?.details
                        };
                    })
                    .assert("policy details surfaced", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        type: "SERVICE_ERROR",
                        service_type: "PASSWORD_POLICY_VIOLATION",
                        details: { failed: ["length"] }
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "confirmMFA({ code }) succeeding returns recovery codes",
            run: async () => {
                
                const recovery = { recovery_codes: ["r1", "r2"] };
                const state = await CTGTest.init("account confirm mfa")
                    .stage("act", async () => {
                        const { account } = await makeSeededClient([
                            { response: success(recovery) }
                        ]);
                        return await account.confirmMFA({ code: "123456" });
                    })
                    .assert("recovery codes returned", (state) => state.subject, CTGTestPredicates.equals<unknown>(recovery))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "updateProfile({}) sends JSON text of {} and invents no property",
            run: async () => {
                const state = await CTGTest.init("account update profile empty")
                    .stage("act", async () => {
                        const { account, transport } = await makeSeededClient([
                            { response: success(profile) }
                        ]);
                        await account.updateProfile({});
                        return transport.requestAt(1).body;
                    })
                    .assert("empty body", (state) => state.subject, CTGTestPredicates.equals<unknown>(JSON.stringify({})))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
