/**
 *
 * Type Declarations
 *
 */

// TYPE :: {type:STRING, code:NUMBER}
// Resolved public error identity.
interface UserbaseErrorResolution {
    type: string;       // Stable public error type name
    code: number;       // Stable public error code
}

/**
 *
 * Class
 *
 */

// Maps client and service failure classifications to stable public errors.
export default class UserbaseError extends Error {

    /* Static Fields */
    static readonly TYPES = {                  // Stable public error type-to-code table
        TRANSPORT_FAILED: 1000,
        RESPONSE_NOT_JSON: 1001,
        MALFORMED_RESPONSE: 1002,
        UNEXPECTED_STATUS: 1003,
        AUTHENTICATION_REQUIRED: 2000,
        TOKEN_UNREADABLE: 2001,
        PARAMETER_REJECTED: 3000,
        SERVICE_ERROR: 3001,
        CONFIGURATION_INVALID: 4000,
    };

    /* Instance Fields */
    readonly type: string;                             // Stable public error type name
    readonly code: number;                             // Stable public error code
    readonly status: number | null;                    // HTTP status associated with the failure, when any
    readonly service_type: string | null;              // Service-native error type for SERVICE_ERROR
    readonly fields: Record<string, unknown> | null;   // Parameter-rejection fields for PARAMETER_REJECTED
    readonly details: Record<string, unknown> | null;  // Client-owned diagnostic details

    // CONSTRUCTOR :: STRING|NUMBER -> this
    // Creates a public userbase error from a known type or code.
    constructor(typeOrCode: string | number) {
        const resolved = UserbaseError.#resolve(typeOrCode);

        super(resolved.type);
        this.name = "UserbaseError";
        this.type = resolved.type;
        this.code = resolved.code;
        this.status = null;
        this.service_type = null;
        this.fields = null;
        this.details = null;
    }

    /**
     *
     * Static Methods
     *
     */

    // METHOD :: STRING|NUMBER -> NUMBER|STRING
    // Resolves a type to its code, or a code to its type.
    static lookup(typeOrCode: string | number): number | string {
        const resolved = UserbaseError.#resolve(typeOrCode);

        return typeof typeOrCode === "string" ? resolved.code : resolved.type;
    }

    /**
     *
     * Private Static Methods
     *
     */

    // METHOD :: STRING|NUMBER -> userbaseErrorResolution
    // Resolves constructor and lookup input.
    static #resolve(typeOrCode: string | number): UserbaseErrorResolution {
        if (typeof typeOrCode === "string" && Object.hasOwn(UserbaseError.TYPES, typeOrCode)) {
            const type = typeOrCode as keyof typeof UserbaseError.TYPES;

            return { type, code: UserbaseError.TYPES[type] };
        }

        if (Number.isInteger(typeOrCode)) {
            for (const [type, code] of Object.entries(UserbaseError.TYPES)) {
                if (code === typeOrCode) {
                    return { type, code };
                }
            }
        }

        throw new TypeError(`Unknown UserbaseError type or code: ${String(typeOrCode)}`);
    }
}

export { UserbaseError };
