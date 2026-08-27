// Type dependencies:
import type {
    Request,                                           // Request shape recorded and asserted by the test double
    Response,                                          // Response shape returned by scripted entries
    Transport,                                         // Declared operation contract implemented by the test double
} from "../../src/types.js";

/**
 *
 * Type Declarations
 *
 */

// TYPE :: T|VOID -> T|PROMISE(T)
// Lazy value resolver accepted by scripted transport entries.
// NOTE: <Value> is the resolved script value type.
type Resolvable<Value> = Value | (() => Value | Promise<Value>);

// TYPE :: "method"|"url"|"body"|"credentials"
// Request fields with direct scalar comparisons.
type RequestAssertKey = "method" | "url" | "body" | "credentials";

// TYPE :: {method:httpMethod?, url:STRING?, headers:ARRAY<STRING, STRING>?, body:STRING|NULL?, credentials:"include"?}
// Expected request fragment checked by a script entry.
interface ScriptRequest {
    method?: Request["method"];                  // Expected HTTP method
    url?: string;                                // Expected rendered URL
    headers?: Partial<Request["headers"]>;       // Expected header subset
    body?: string | null;                        // Expected JSON body text, or null
    credentials?: Request["credentials"];        // Expected cookie mode
}

// TYPE :: {request:scriptRequest?, response:resolvable<response>?, reject:resolvable<error>?}
// One expected transport application.
export interface ScriptEntry {
    request?: ScriptRequest;                     // Optional request assertion for this application
    response?: Resolvable<Response>;             // Response to resolve with
    reject?: Resolvable<Error>;                  // Error to reject with instead of returning a response
}

/**
 *
 * Class
 *
 */

// Supplies an ordered deterministic transport for conformance tests.
export default class ScriptedTransport implements Transport {

    /* Instance Fields */
    private readonly _script: ScriptEntry[];      // Remaining scripted entries in application order
    private readonly _requests: Request[];        // Requests received so far in application order

    // CONSTRUCTOR :: [scriptEntry] -> this
    // Creates a transport with a copy of the supplied script.
    constructor(script: ScriptEntry[]) {
        this._script = Array.isArray(script) ? [...script] : [];
        this._requests = [];
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: request -> PROMISE(response)
    // Records, validates, and resolves one scripted transport application.
    async send(request: Request): Promise<Response> {
        this._requests.push(request);

        const entry = this._script.shift();
        if (entry === undefined) {
            throw new Error(`Unexpected transport request: ${request.method} ${request.url}`);
        }

        if (entry.request !== undefined) {
            ScriptedTransport.assertRequest(request, entry.request);
        }

        if (Object.hasOwn(entry, "reject")) {
            if (entry.reject === undefined) {
                throw new Error("Scripted reject entry must define an error");
            }

            throw await ScriptedTransport.#resolve(entry.reject);
        }

        if (entry.response === undefined) {
            throw new Error("Scripted transport entry must define a response");
        }

        return await ScriptedTransport.#resolve(entry.response);
    }

    // METHOD :: VOID -> [request]
    // Returns a copy of every request received so far.
    requests(): Request[] {
        return [...this._requests];
    }

    // METHOD :: NUMBER -> request
    // Returns one recorded request by index.
    requestAt(index: number): Request {
        const request = this._requests[index];
        if (request === undefined) {
            throw new Error(`Expected transport request at index ${index}`);
        }

        return request;
    }

    // METHOD :: VOID -> request
    // Returns the most recently recorded request.
    lastRequest(): Request {
        if (this._requests.length === 0) {
            throw new Error("Expected at least one transport request");
        }

        return this.requestAt(this._requests.length - 1);
    }

    /**
     *
     * Static Methods
     *
     */

    // Static Factory Method :: [scriptEntry] -> scriptedTransport
    // Creates a transport with a copy of the supplied script.
    static init(script: ScriptEntry[]): ScriptedTransport {
        return new this(script);
    }

    // METHOD :: request, scriptRequest -> VOID
    // Asserts that a recorded request matches the expected fragment.
    static assertRequest(actual: Request, expected: ScriptRequest): void {
        for (const key of ["method", "url", "body", "credentials"] as const satisfies readonly RequestAssertKey[]) {
            if (Object.hasOwn(expected, key) && !ScriptedTransport.#isDeepStrictEqual(actual[key], expected[key])) {
                throw new Error(
                    `Request ${key} mismatch: expected ${JSON.stringify(expected[key])}, ` +
                    `got ${JSON.stringify(actual[key])}`,
                );
            }
        }

        if (expected.headers !== undefined) {
            const actualHeaders = actual.headers ?? {};
            for (const [key, value] of Object.entries(expected.headers)) {
                if (!ScriptedTransport.#isDeepStrictEqual(actualHeaders[key], value)) {
                    throw new Error(
                        `Request header ${key} mismatch: expected ${JSON.stringify(value)}, ` +
                        `got ${JSON.stringify(actualHeaders[key])}`,
                    );
                }
            }
        }
    }

    /**
     *
     * Private Static Methods
     *
     */

    // METHOD :: resolvable<T> -> T|PROMISE(T)
    // Resolves a static or lazy script value.
    static #resolve<Value>(value: Resolvable<Value>): Value | Promise<Value> {
        if (typeof value === "function") {
            return (value as () => Value | Promise<Value>)();
        }

        return value;
    }

    // METHOD :: UNKNOWN, UNKNOWN -> BOOLEAN
    // Compares request fragments by their JSON representation.
    static #isDeepStrictEqual(left: unknown, right: unknown): boolean {
        return JSON.stringify(left) === JSON.stringify(right);
    }
}

export { ScriptedTransport };
