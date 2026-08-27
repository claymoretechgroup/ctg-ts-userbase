// Dependencies:
import UserbaseError from "./UserbaseError.js";             // Public error class used for client-owned failures

// Type dependencies:
import type {
    Claims,                                                  // Decoded token claims stored in session state
    Clock,                                                   // Declared time operation accepted by construction
    Config,                                                  // Caller-supplied client construction options
    Credential,                                              // Bearer-token selector accepted by request()
    HTTPMethod,                                              // HTTP method vocabulary accepted by request()
    Request,                                                 // Transport request shape built by request()
    Response,                                                // Transport response shape decoded by request()
    Transport,                                               // Declared request operation accepted by construction
    UserbaseSession,                                         // Public session state returned to applications
} from "./types.js";

export const ESTABLISH_SESSION = Symbol("establishSession"); // Internal session-establishment hook used by Authentication
export const CLEAR_SESSION = Symbol("clearSession");         // Internal session-clearing hook used by Authentication

/**
 *
 * Type Declarations
 *
 */

// TYPE :: {method:httpMethod, path:STRING, query:ARRAY<STRING, UNKNOWN>?, body:ARRAY<STRING, UNKNOWN>?, credential:credential, eligible:BOOLEAN, replayed:BOOLEAN}
// Captured request inputs used to rebuild one renewal replay.
interface OriginalRequest {
    method: HTTPMethod;                     // HTTP method selected by the original call
    path: string;                           // Service path selected by the original call
    query?: Record<string, unknown>;        // Optional query fields selected by the original call
    body?: Record<string, unknown>;         // Optional body fields selected by the original call
    credential: Credential;                 // Credential selector selected by the original call
    eligible: boolean;                      // Whether the request may trigger a refresh replay
    replayed: boolean;                      // Whether this request has already consumed its one replay
}

// TYPE :: {message:UNKNOWN?, status:NUMBER|NULL?, service_type:STRING|NULL?, fields:UNKNOWN?, details:UNKNOWN?}
// Optional decoration applied to a newly built UserbaseError.
interface ErrorFields {
    message?: unknown;                      // Replacement message when the service supplied one
    status?: number | null;                 // HTTP status associated with the failure
    service_type?: string | null;           // Service-native error type for SERVICE_ERROR
    fields?: unknown;                       // Parameter-rejection field map from the service
    details?: unknown;                      // Client-owned failure details
}

// TYPE :: userbaseSession -> VOID
// Listener registered for session-state mutation notifications.
type SessionListener = (session: UserbaseSession) => void;

// TYPE :: userbaseError & {status:NUMBER|NULL, service_type:STRING|NULL, fields:ARRAY<STRING, UNKNOWN>|NULL, details:ARRAY<STRING, UNKNOWN>|NULL}
// Writable view used internally while decorating readonly public error fields.
type MutableUserbaseError = UserbaseError & {
    status: number | null;                         // Mutable status slot during error decoration
    service_type: string | null;                   // Mutable service error type slot during decoration
    fields: Record<string, unknown> | null;        // Mutable parameter field slot during decoration
    details: Record<string, unknown> | null;       // Mutable detail slot during decoration
};

/**
 *
 * Class
 *
 */

// Holds one user's session state and applies the shared request primitive.
export default class UserbaseClient {

    /* Static Fields */
    private static readonly PLATFORM_TRANSPORT: Transport = {              // Default fetch-backed transport for production construction
        send: (request: Request): Promise<Response> => UserbaseClient.#platformSend(request),
    };
    private static readonly PLATFORM_CLOCK: Clock = {                      // Default Date-backed clock for production construction
        now: (): number => UserbaseClient.#platformNow(),
    };

    /* Instance Fields */
    private readonly _baseUrl: string;                                     // Service origin prefix with trailing slash removed
    private readonly _transport: Transport;                                // Declared operation used for every service request
    private readonly _clock: Clock;                                        // Declared operation used for session-active checks
    private _sessionState: UserbaseSession;                                // Current in-memory access-token session state
    private readonly _listeners: Map<number, SessionListener>;             // Registered session listeners in registration order
    private _listenerId: number;                                           // Next listener id for idempotent unsubscribe closures
    private _renewalFlight: Promise<void> | null;                          // Shared refresh flight, or null when no renewal is active

    // CONSTRUCTOR :: config -> this
    // Creates a client over supplied or platform-default declared operations.
    constructor(config: Config) {
        const supplied = config as Partial<Config> | undefined;
        const options = supplied ?? {};

        if (options.transport !== undefined && typeof options.transport?.send !== "function") {
            throw UserbaseClient.#configurationError("transport");
        }

        if (options.clock !== undefined && typeof options.clock?.now !== "function") {
            throw UserbaseClient.#configurationError("clock");
        }

        if (options.base_url !== undefined && typeof options.base_url !== "string") {
            throw UserbaseClient.#configurationError("base_url");
        }

        const baseUrl = options.base_url ?? "";

        this._baseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
        this._transport = options.transport ?? UserbaseClient.PLATFORM_TRANSPORT;
        this._clock = options.clock ?? UserbaseClient.PLATFORM_CLOCK;
        this._sessionState = { access_token: null, claims: null };
        this._listeners = new Map();
        this._listenerId = 0;
        this._renewalFlight = null;
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: httpMethod, STRING, ARRAY<STRING, UNKNOWN>?, ARRAY<STRING, UNKNOWN>?, credential? -> PROMISE(UNKNOWN|VOID)
    // Sends a service request through the shared primitive.
    async request(
        method: HTTPMethod,
        path: string,
        query: Record<string, unknown> | undefined = undefined,
        body: Record<string, unknown> | undefined = undefined,
        credential: Credential = "session",
    ): Promise<unknown | void> {
        return await this.#request(method, path, query, body, credential, false);
    }

    // METHOD :: VOID -> userbaseSession
    // Returns a defensive copy of the current session.
    session(): UserbaseSession {
        return this.#copySession(this._sessionState);
    }

    // METHOD :: (userbaseSession -> VOID) -> (VOID -> VOID)
    // Registers a session listener and returns an idempotent unsubscribe operation.
    subscribe(listener: SessionListener): () => void {
        const id = this._listenerId;
        let subscribed = true;

        this._listenerId += 1;
        this._listeners.set(id, listener);

        return () => {
            if (!subscribed) {
                return;
            }

            subscribed = false;
            this._listeners.delete(id);
        };
    }

    // METHOD :: VOID -> BOOLEAN
    // Checks whether held claims are unexpired according to the bound clock.
    isSessionActive(): boolean {
        return this._sessionState.claims !== null && this._clock.now() < this._sessionState.claims.exp;
    }

    // METHOD :: STRING -> VOID
    // Stores an access token and its decoded claims.
    [ESTABLISH_SESSION](accessToken: string): void {
        this.#setSession({ access_token: accessToken, claims: UserbaseClient.decodeClaims(accessToken) });
    }

    // METHOD :: VOID -> VOID
    // Clears access-token session state.
    [CLEAR_SESSION](): void {
        this.#setSession({ access_token: null, claims: null });
    }

    /**
     *
     * Private Methods
     *
     */

    // METHOD :: httpMethod, STRING, ARRAY<STRING, UNKNOWN>?, ARRAY<STRING, UNKNOWN>?, credential, BOOLEAN -> PROMISE(UNKNOWN|VOID)
    // Applies the request algorithm, optionally marking a one-time renewal replay.
    async #request(
        method: HTTPMethod,
        path: string,
        query: Record<string, unknown> | undefined,
        body: Record<string, unknown> | undefined,
        credential: Credential,
        replayed: boolean,
    ): Promise<unknown | void> {
        const url = this.#buildUrl(path, query);
        const resolvedCredential = this.#resolveCredential(credential);
        const eligible = credential === "session" && resolvedCredential !== null;
        const request = this.#buildRequest(method, url, body, resolvedCredential);

        let response: Response;
        try {
            response = await this._transport.send(request);
        } catch {
            throw UserbaseClient.#transportError(method, url);
        }

        return await this.#decodeResponse(response, { method, path, query, body, credential, eligible, replayed });
    }

    // METHOD :: response, originalRequest -> PROMISE(UNKNOWN|VOID)
    // Decodes and classifies one response.
    async #decodeResponse(response: Response, original: OriginalRequest): Promise<unknown | void> {
        if (response.status === 204) {
            return undefined;
        }

        const decoded = this.#parseResponseBody(response);

        if (!UserbaseClient.#isMap(decoded) || typeof decoded.success !== "boolean" || !Object.hasOwn(decoded, "result")) {
            throw UserbaseClient.#error("MALFORMED_RESPONSE", { status: response.status });
        }

        if (decoded.success) {
            return decoded.result;
        }

        if (response.status === 401) {
            if (typeof decoded.result !== "string") {
                throw UserbaseClient.#error("UNEXPECTED_STATUS", { status: response.status });
            }

            if (original.eligible && !original.replayed) {
                await this.#renewSession();
                return await this.#request(original.method, original.path, original.query, original.body, original.credential, true);
            }

            throw UserbaseClient.#error("AUTHENTICATION_REQUIRED", {
                message: decoded.result,
                status: response.status,
            });
        }

        if (typeof decoded.result === "string") {
            throw UserbaseClient.#error("UNEXPECTED_STATUS", { status: response.status });
        }

        if (UserbaseClient.#isMap(decoded.result)) {
            if (typeof decoded.result.type === "string") {
                throw UserbaseClient.#error("SERVICE_ERROR", {
                    status: response.status,
                    service_type: decoded.result.type,
                    message: decoded.result.message,
                    details: decoded.result.details ?? null,
                });
            }

            throw UserbaseClient.#error("PARAMETER_REJECTED", {
                status: response.status,
                fields: decoded.result,
            });
        }

        throw UserbaseClient.#error("MALFORMED_RESPONSE", { status: response.status });
    }

    // METHOD :: response -> UNKNOWN
    // Parses JSON response text and maps invalid JSON to a client error.
    #parseResponseBody(response: Response): unknown {
        try {
            return JSON.parse(response.body) as unknown;
        } catch {
            throw UserbaseClient.#error("RESPONSE_NOT_JSON", {
                status: response.status,
                details: { body_preview: String(response.body ?? "").slice(0, 200) },
            });
        }
    }

    // METHOD :: VOID -> PROMISE(VOID)
    // Performs a single shared session renewal.
    async #renewSession(): Promise<void> {
        if (this._renewalFlight === null) {
            this._renewalFlight = this.#request("POST", "/auth/refresh", undefined, undefined, "none", true)
                .then((result) => {
                    const accessToken = UserbaseClient.#isMap(result) ? result.access_token : undefined;
                    this[ESTABLISH_SESSION](accessToken as string);
                })
                .catch((error: unknown) => {
                    this[CLEAR_SESSION]();
                    throw error;
                })
                .finally(() => {
                    this._renewalFlight = null;
                });
        }

        await this._renewalFlight;
    }

    // METHOD :: STRING, ARRAY<STRING, UNKNOWN>? -> STRING
    // Builds a URL with ordered percent-encoded query parameters.
    #buildUrl(path: string, query: Record<string, unknown> | undefined): string {
        const parts: string[] = [];

        for (const [name, value] of Object.entries(query ?? {})) {
            if (value !== undefined) {
                parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
            }
        }

        return `${this._baseUrl}${path}${parts.length > 0 ? `?${parts.join("&")}` : ""}`;
    }

    // METHOD :: credential? -> STRING|NULL
    // Resolves the bearer credential for a request.
    #resolveCredential(credential: Credential | undefined): string | null {
        if (credential === "none") {
            return null;
        }

        if (credential === undefined || credential === "session") {
            return this._sessionState.access_token;
        }

        return credential;
    }

    // METHOD :: httpMethod, STRING, ARRAY<STRING, UNKNOWN>?, STRING|NULL -> request
    // Builds the transport request object.
    #buildRequest(
        method: HTTPMethod,
        url: string,
        body: Record<string, unknown> | undefined,
        resolvedCredential: string | null,
    ): Request {
        const headers: Record<string, string> = { Accept: "application/json" };

        if (resolvedCredential !== null) {
            headers.Authorization = `Bearer ${resolvedCredential}`;
        }

        if (body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        return {
            method,
            url,
            headers,
            body: body === undefined ? null : JSON.stringify(this.#presentFields(body)),
            credentials: "include",
        };
    }

    // METHOD :: userbaseSession -> userbaseSession
    // Copies session state and its claim object for defensive exposure.
    #copySession(session: UserbaseSession): UserbaseSession {
        return {
            access_token: session.access_token,
            claims: session.claims === null ? null : { ...session.claims },
        };
    }

    // METHOD :: userbaseSession -> VOID
    // Replaces session state and notifies listeners in registration order.
    #setSession(session: UserbaseSession): void {
        this._sessionState = this.#copySession(session);

        for (const listener of this._listeners.values()) {
            listener(this.session());
        }
    }

    // METHOD :: ARRAY<STRING, UNKNOWN> -> ARRAY<STRING, UNKNOWN>
    // Drops undefined fields while preserving listed property order.
    #presentFields(fields: Record<string, unknown>): Record<string, unknown> {
        const present: Record<string, unknown> = {};

        for (const [name, value] of Object.entries(fields ?? {})) {
            if (value !== undefined) {
                present[name] = value;
            }
        }

        return present;
    }

    /**
     *
     * Static Methods
     *
     */

    // METHOD :: STRING -> claims
    // Decodes the unsigned JWT claim segment.
    static decodeClaims(accessToken: string): Claims {
        try {
            const parts = String(accessToken).split(".");
            if (parts.length !== 3 || parts[1] === undefined) {
                throw new Error("bad token");
            }

            const claims = JSON.parse(UserbaseClient.#base64UrlDecode(parts[1])) as unknown;
            if (!UserbaseClient.#isMap(claims)) {
                throw new Error("bad claims");
            }

            return claims as unknown as Claims;
        } catch {
            throw UserbaseClient.#error("TOKEN_UNREADABLE");
        }
    }

    /**
     *
     * Private Static Methods
     *
     */

    // METHOD :: request -> PROMISE(response)
    // Sends one request with fetch and returns raw response text for any HTTP status.
    static async #platformSend(request: Request): Promise<Response> {
        const response = await fetch(request.url, {
            method: request.method,
            headers: request.headers,
            body: request.body,
            credentials: request.credentials,
        });

        return {
            status: response.status,
            headers: Object.fromEntries(response.headers.entries()),
            body: await response.text(),
        };
    }

    // METHOD :: VOID -> timestamp
    // Returns current Unix time in whole seconds.
    static #platformNow(): number {
        return Math.floor(Date.now() / 1000);
    }

    // METHOD :: STRING -> STRING
    // Decodes a base64url string in browser and Node runtimes.
    static #base64UrlDecode(value: string): string {
        const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
        const padded = normalized.padEnd(normalized.length + ((4 - normalized.length % 4) % 4), "=");
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

        return new TextDecoder().decode(bytes);
    }

    // METHOD :: STRING -> userbaseError
    // Creates a configuration error for a named field.
    static #configurationError(field: string): UserbaseError {
        return UserbaseClient.#error("CONFIGURATION_INVALID", { details: { field } });
    }

    // METHOD :: httpMethod, STRING -> userbaseError
    // Creates a transport error with request coordinates.
    static #transportError(method: HTTPMethod, url: string): UserbaseError {
        return UserbaseClient.#error("TRANSPORT_FAILED", {
            status: null,
            details: { method, url },
        });
    }

    // METHOD :: STRING, errorFields? -> userbaseError
    // Creates and decorates a public client error.
    static #error(type: string, fields: ErrorFields = {}): UserbaseError {
        const error = new UserbaseError(type) as MutableUserbaseError;

        if (Object.hasOwn(fields, "message")) {
            error.message = fields.message as string;
        }

        if (Object.hasOwn(fields, "status")) {
            error.status = fields.status ?? null;
        }

        if (Object.hasOwn(fields, "service_type")) {
            error.service_type = fields.service_type ?? null;
        }

        if (Object.hasOwn(fields, "fields")) {
            error.fields = fields.fields as Record<string, unknown> | null;
        }

        if (Object.hasOwn(fields, "details")) {
            error.details = fields.details as Record<string, unknown> | null;
        }

        return error;
    }

    // METHOD :: UNKNOWN -> BOOLEAN
    // Checks for a non-array object map.
    static #isMap(value: unknown): value is Record<string, unknown> {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }
}

export { UserbaseClient };
