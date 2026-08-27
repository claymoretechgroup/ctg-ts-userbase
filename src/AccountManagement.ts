// Dependencies:
import UserbaseClient from "./UserbaseClient.js";             // Client whose request primitive this category applies

// Type dependencies:
import type { TokenArgs } from "./Authentication.js";         // Emailed-token argument shared with authentication flows
import type {
    Profile,                                                  // User profile returned by account operations
    SessionSummary,                                           // Session summary returned by session-listing operations
} from "./types.js";

/**
 *
 * Type Declarations
 *
 */

// TYPE :: {name:STRING|NULL?}
// Arguments sent to profile update.
export interface UpdateProfileArgs {
    name?: string | null;             // Replacement display name, or null to clear it
}

// TYPE :: {current_password:STRING, new_password:STRING}
// Arguments sent to password change.
export interface ChangePasswordArgs {
    current_password: string;         // Current password supplied to authorize the change
    new_password: string;             // Replacement password supplied to the service
}

// TYPE :: {new_email:STRING, password:STRING, code:STRING?, recovery_code:STRING?}
// Arguments sent to email-change request.
export interface RequestEmailChangeArgs {
    new_email: string;                // Requested replacement email address
    password: string;                 // Current password supplied to authorize the change
    code?: string;                    // TOTP code, when second factor is required
    recovery_code?: string;           // Recovery code, when recovery verification is used
}

// TYPE :: {code:STRING}
// Arguments sent to MFA setup confirmation.
export interface ConfirmMFAArgs {
    code: string;                     // TOTP code proving the setup secret was enrolled
}

// TYPE :: {password:STRING, code:STRING?, recovery_code:STRING?}
// Arguments sent to MFA disable.
export interface DisableMFAArgs {
    password: string;                 // Current password supplied to authorize disablement
    code?: string;                    // TOTP code, when second factor is used
    recovery_code?: string;           // Recovery code, when recovery verification is used
}

// TYPE :: {id:STRING}
// Arguments carrying a string identifier.
export interface IdStringArgs {
    id: string;                       // Service identifier supplied in the query string
}

/**
 *
 * Class
 *
 */

// Applies account-management endpoint operations to a userbase client.
export default class AccountManagement {

    /* Instance Fields */
    private readonly _client: UserbaseClient;                 // Client whose request primitive and session state this category uses

    // CONSTRUCTOR :: userbaseClient -> this
    // Creates account-management operations over one client.
    constructor(client: UserbaseClient) {
        this._client = client;
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: VOID -> PROMISE(profile)
    // Reads the current profile using the session bearer credential.
    getProfile(): Promise<Profile> {
        return this._client.request("GET", "/me") as Promise<Profile>;
    }

    // METHOD :: updateProfileArgs -> PROMISE(profile)
    // Updates current profile fields.
    updateProfile(args: UpdateProfileArgs): Promise<Profile> {
        return this._client.request("PATCH", "/me", undefined, AccountManagement.#pick(args, ["name"])) as Promise<Profile>;
    }

    // METHOD :: changePasswordArgs -> PROMISE({status:STRING})
    // Changes the current password.
    changePassword(args: ChangePasswordArgs): Promise<{ status: "password_changed" }> {
        return this._client.request(
            "POST",
            "/me/password",
            undefined,
            AccountManagement.#pick(args, ["current_password", "new_password"]),
        ) as Promise<{ status: "password_changed" }>;
    }

    // METHOD :: requestEmailChangeArgs -> PROMISE({status:STRING})
    // Starts an email-change verification flow.
    requestEmailChange(args: RequestEmailChangeArgs): Promise<{ status: "verification_sent" }> {
        return this._client.request(
            "POST",
            "/me/email",
            undefined,
            AccountManagement.#pick(args, ["new_email", "password", "code", "recovery_code"]),
        ) as Promise<{ status: "verification_sent" }>;
    }

    // METHOD :: tokenArgs -> PROMISE(profile)
    // Confirms an email-change token without sending a bearer credential.
    confirmEmailChange(args: TokenArgs): Promise<Profile> {
        return this._client.request("POST", "/me/email/confirm", undefined, AccountManagement.#pick(args, ["token"]), "none") as Promise<Profile>;
    }

    // METHOD :: tokenArgs -> PROMISE({status:STRING})
    // Reverts an email-change token without sending a bearer credential.
    revertEmailChange(args: TokenArgs): Promise<{ status: "reverted" }> {
        return this._client.request(
            "POST",
            "/me/email/revert",
            undefined,
            AccountManagement.#pick(args, ["token"]),
            "none",
        ) as Promise<{ status: "reverted" }>;
    }

    // METHOD :: VOID -> PROMISE({provisioning_uri:STRING, secret:STRING})
    // Requests MFA setup material without rendering QR concerns.
    setupMFA(): Promise<{ provisioning_uri: string; secret: string }> {
        return this._client.request("POST", "/mfa/setup") as Promise<{ provisioning_uri: string; secret: string }>;
    }

    // METHOD :: confirmMFAArgs -> PROMISE({recovery_codes:[STRING]})
    // Confirms MFA setup.
    confirmMFA(args: ConfirmMFAArgs): Promise<{ recovery_codes: string[] }> {
        return this._client.request("POST", "/mfa/confirm", undefined, AccountManagement.#pick(args, ["code"])) as Promise<{ recovery_codes: string[] }>;
    }

    // METHOD :: disableMFAArgs -> PROMISE(profile)
    // Disables MFA on the current account.
    disableMFA(args: DisableMFAArgs): Promise<Profile> {
        return this._client.request(
            "POST",
            "/mfa/disable",
            undefined,
            AccountManagement.#pick(args, ["password", "code", "recovery_code"]),
        ) as Promise<Profile>;
    }

    // METHOD :: VOID -> PROMISE([sessionSummary])
    // Lists sessions for the current account.
    listSessions(): Promise<SessionSummary[]> {
        return this._client.request("GET", "/me/sessions") as Promise<SessionSummary[]>;
    }

    // METHOD :: idStringArgs -> PROMISE(VOID)
    // Revokes one session by query id.
    revokeSession(args: IdStringArgs): Promise<void> {
        return this._client.request("DELETE", "/me/session", AccountManagement.#pick(args, ["id"])) as Promise<void>;
    }

    // METHOD :: VOID -> PROMISE({status:STRING, count:NUMBER})
    // Revokes all other sessions for the current account.
    revokeOtherSessions(): Promise<{ status: "revoked"; count: number }> {
        return this._client.request("DELETE", "/me/sessions") as Promise<{ status: "revoked"; count: number }>;
    }

    /**
     *
     * Static Methods
     *
     */

    // Static Factory Method :: userbaseClient -> accountManagement
    // Creates account-management operations over one client.
    static init(client: UserbaseClient): AccountManagement {
        return new this(client);
    }

    /**
     *
     * Private Static Methods
     *
     */

    // METHOD :: OBJECT, [STRING] -> ARRAY<STRING, UNKNOWN>
    // Copies named present fields in listed order.
    static #pick(source: object | undefined, names: string[]): Record<string, unknown> {
        const sourceMap = source as Record<string, unknown> | undefined;
        const result: Record<string, unknown> = {};

        for (const name of names) {
            if (sourceMap?.[name] !== undefined) {
                result[name] = sourceMap[name];
            }
        }

        return result;
    }
}

export { AccountManagement };
