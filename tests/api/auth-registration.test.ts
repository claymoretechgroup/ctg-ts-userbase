// realizes: core/03-authentication.md > Conformance Test Cases > Registration and Verification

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

const failure = (status: number, result: unknown) => ({
    status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: false, result })
});

const profile = { id: "u1", email: "a@example.test", name: null, roles: [], group_ids: [], totp_enabled: false, email_verified: true };

const makeClient = (script: TestScriptEntry[]) => {
    const transport = ScriptedTransport.init(script);
    const client = new UserbaseClient({ base_url: "https://s", transport, clock: FixedClock.init(1000) });
    return { client, transport, auth: Authentication.init(client) };
};

const rejectValue = async (promise: TestPromise): Promise<TestErrorShape | null> => {
    try {
        await promise;
        return null;
    } catch (error) {
        return error as TestErrorShape;
    }
};

const testFile: TestFile = {
    label: "authentication registration and verification conformance",
    cases: [
        {
            label: "register({ email, password }) succeeding: returns verification_sent, session unchanged, no listener applied",
            run: async () => {
                const state = await CTGTest.init("register success")
                    .stage("act", async () => {
                        const seen: unknown[] = [];
                        const { client, auth } = makeClient([{ response: success({ status: "verification_sent" }) }]);
                        client.subscribe((session) => seen.push(session));
                        const result = await auth.register({ email: "a@example.test", password: "p" });
                        return { result, session: client.session(), listenerCount: seen.length };
                    })
                    .assert("register effects", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: { status: "verification_sent" },
                        session: { access_token: null, claims: null },
                        listenerCount: 0
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "register with an existing address and the same service success shape returns it with no error",
            run: async () => {
                const state = await CTGTest.init("register existing address")
                    .stage("act", async () => {
                        const { auth } = makeClient([{ response: success({ status: "verification_sent" }) }]);
                        return await auth.register({ email: "a@example.test", password: "p" });
                    })
                    .assert("no enumeration", (state) => state.subject,
                        CTGTestPredicates.equals<unknown>({ status: "verification_sent" }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "register({ email: \"nope\" }) surfaces the service's 422 parameter failure with fields verbatim after one application",
            run: async () => {
                
                const fields = { email: "Invalid email", password: "Required" };
                const state = await CTGTest.init("register parameter rejected")
                    .stage("act", async () => {
                        const { auth, transport } = makeClient([{ response: failure(422, fields) }]);
                        const error = await rejectValue(auth.register(
                            // @ts-expect-error missing password verifies runtime parameter rejection
                            { email: "nope" }
                        ));
                        return { type: error?.type, fields: error?.fields, count: transport.requests().length };
                    })
                    .assert("parameter failure", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        type: "PARAMETER_REJECTED",
                        fields,
                        count: 1
                    }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "verifyEmail({ token }) succeeding: returns the profile and leaves session state unchanged",
            run: async () => {
                const state = await CTGTest.init("verify email success")
                    .stage("act", async () => {
                        const { client, auth } = makeClient([{ response: success(profile) }]);
                        const result = await auth.verifyEmail({ token: "verify-token" });
                        return { result, session: client.session() };
                    })
                    .assert("verified profile without session", (state) => state.subject, CTGTestPredicates.equals<unknown>({
                        result: profile,
                        session: { access_token: null, claims: null }
                    }))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
