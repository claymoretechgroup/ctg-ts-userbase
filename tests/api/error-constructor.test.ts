// realizes: core/02-client.md > Conformance Test Cases > Error Constructor

import {
    CTGTest,                         // Chainable conformance test runner
    CTGTestPredicates,               // Predicate helpers for conformance assertions
} from "ctg-js-test";
import type { TestFile } from "../run.js";                         // Test manifest contract consumed by the CTG-native runner
import UserbaseError from "../../src/UserbaseError.js";              // Public error class under conformance test

const thrownBy = (fn: () => unknown) => {
    try {
        fn();
        return null;
    } catch (error) {
        return error as TestErrorShape;
    }
};

const testFile: TestFile = {
    label: "core client error constructor conformance",
    cases: [
        {
            label: "error constructor with \"SERVICE_ERROR\" produces type SERVICE_ERROR and code 3001",
            run: async () => {
                const state = await CTGTest.init("error constructor name")
                    .stage("construct", () => new UserbaseError("SERVICE_ERROR"))
                    .assert("type and code", (state) => ({ type: state.subject.type, code: state.subject.code }),
                        CTGTestPredicates.equals<unknown>({ type: "SERVICE_ERROR", code: 3001 }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "error constructor with 3001 produces type SERVICE_ERROR and code 3001",
            run: async () => {
                const state = await CTGTest.init("error constructor code")
                    .stage("construct", () => new UserbaseError(3001))
                    .assert("type and code", (state) => ({ type: state.subject.type, code: state.subject.code }),
                        CTGTestPredicates.equals<unknown>({ type: "SERVICE_ERROR", code: 3001 }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "error constructor with \"NOT_A_TYPE\" raises the platform native argument error immediately",
            run: async () => {
                const state = await CTGTest.init("error constructor bad name")
                    .stage("construct", () => thrownBy(() => new UserbaseError("NOT_A_TYPE")))
                    .assert("native argument error", (state) => state.subject instanceof TypeError, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "error constructor with 9999 raises the platform native argument error",
            run: async () => {
                const state = await CTGTest.init("error constructor bad code")
                    .stage("construct", () => thrownBy(() => new UserbaseError(9999)))
                    .assert("native argument error", (state) => state.subject instanceof TypeError, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "lookup(\"TRANSPORT_FAILED\") resolves 1000 and lookup(1000) resolves \"TRANSPORT_FAILED\"",
            run: async () => {
                const state = await CTGTest.init("error lookup")
                    .stage("lookup", () => ({
                        code: UserbaseError.lookup("TRANSPORT_FAILED"),
                        type: UserbaseError.lookup(1000)
                    }))
                    .assert("bidirectional lookup", (state) => state.subject,
                        CTGTestPredicates.equals<unknown>({ code: 1000, type: "TRANSPORT_FAILED" }))
                    .start(undefined);
                return state;
            }
        },

        {
            label: "lookup(\"NOT_A_TYPE\") raises the platform native argument error",
            run: async () => {
                const state = await CTGTest.init("error lookup bad name")
                    .stage("lookup", () => thrownBy(() => UserbaseError.lookup("NOT_A_TYPE")))
                    .assert("native argument error", (state) => state.subject instanceof TypeError, CTGTestPredicates.equals<unknown>(true))
                    .start(undefined);
                return state;
            }
        }
    ]
};

export default testFile;
