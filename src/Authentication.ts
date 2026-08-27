// Dependencies:
import UserbaseClient, {
    CLEAR_SESSION,                                      // Symbol-keyed hook that clears local session state
    ESTABLISH_SESSION,                                  // Symbol-keyed hook that stores a successful access token
} from "./UserbaseClient.js";

// Type dependencies:
import type {
    Authenticated,                                      // Completed authentication result returned by login flows
    LoginResult,                                        // Login result union including MFA challenges
    Profile,                                            // User profile returned by token verification
} from "./types.js";

/**
 *
 * Type Declarations
 *
 */

// TYPE :: {email:STRING, password:STRING, name:STRING|NULL?}
// Arguments sent to registration.
export interface RegisterArgs {
    email: string;              // Email address to register
    password: string;           // Password supplied to the service
    name?: string | null;       // Optional display name
}

// TYPE :: {token:STRING}
// Arguments carrying an emailed service token.
export interface TokenArgs {
    token: string;              // Emailed token value
}

// TYPE :: {email:STRING, password:STRING}
// Arguments sent to login.
export interface LoginArgs {
    email: string;              // Email address identifying the account
    password: string;           // Password supplied to the service
}

// TYPE :: {mfa_token:STRING, code:STRING?, recovery_code:STRING?}
// Arguments sent to MFA verification.
export interface VerifyMFAArgs {
    mfa_token: string;          // Temporary MFA bearer token returned by login
    code?: string;              // TOTP code, when using authenticator verification
    recovery_code?: string;     // Recovery code, when using recovery verification
}

// TYPE :: {email:STRING}
// Arguments sent to password-reset request.
export interface ForgotPasswordArgs {
    email: string;              // Email address receiving a reset token
}

// TYPE :: {token:STRING, new_password:STRING, code:STRING?, recovery_code:STRING?}
// Arguments sent to password reset.
export interface ResetPasswordArgs {
    token: string;              // Password-reset token
    new_password: string;       // Replacement password supplied to the service
    code?: string;              // TOTP code, when the reset requires second factor
    recovery_code?: string;     // Recovery code, when the reset uses recovery verification
}

/**
 *
 * Class
 *
 */

// Applies authentication endpoint operations to a userbase client.
export default class Authentication {

    /* Instance Fields */
    private readonly _client: UserbaseClient;           // Client whose request primitive and session state this category uses

    // CONSTRUCTOR :: userbaseClient -> this
    // Creates authentication operations over one client.
    constructor(client: UserbaseClient) {
        this._client = client;
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: registerArgs -> PROMISE({status:STRING})
    // Registers a new user without sending a bearer credential.
    register(args: RegisterArgs): Promise<{ status: "verification_sent" }> {
        return this._client.request(
            "POST",
            "/auth/register",
            undefined,
            Authentication.#pick(args, ["email", "password", "name"]),
            "none",
        ) as Promise<{ status: "verification_sent" }>;
    }

    // METHOD :: tokenArgs -> PROMISE(profile)
    // Verifies an email-token flow without sending a bearer credential.
    verifyEmail(args: TokenArgs): Promise<Profile> {
        return this._client.request("POST", "/auth/verify-email", undefined, Authentication.#pick(args, ["token"]), "none") as Promise<Profile>;
    }

    // METHOD :: loginArgs -> PROMISE(loginResult)
    // Logs in and stores completed sessions, while MFA challenges leave state unchanged.
    async login(args: LoginArgs): Promise<LoginResult> {
        const result = await this._client.request(
            "POST",
            "/auth/login",
            undefined,
            Authentication.#pick(args, ["email", "password"]),
            "none",
        ) as LoginResult;

        if (result?.mfa_required === true) {
            return result;
        }

        this._client[ESTABLISH_SESSION](result.access_token);
        return result;
    }

    // METHOD :: verifyMFAArgs -> PROMISE(authenticated)
    // Completes an MFA login with the challenge token as bearer credential.
    async verifyMFA(args: VerifyMFAArgs): Promise<Authenticated> {
        const result = await this._client.request(
            "POST",
            "/auth/mfa/verify",
            undefined,
            Authentication.#pick(args, ["code", "recovery_code"]),
            args.mfa_token,
        ) as Authenticated;

        this._client[ESTABLISH_SESSION](result.access_token);
        return result;
    }

    // METHOD :: VOID -> PROMISE(authenticated)
    // Renews the access-token session through the browser-held cookie.
    async refresh(): Promise<Authenticated> {
        try {
            const result = await this._client.request("POST", "/auth/refresh", undefined, undefined, "none") as Authenticated;
            this._client[ESTABLISH_SESSION](result.access_token);
            return result;
        } catch (error) {
            this._client[CLEAR_SESSION]();
            throw error;
        }
    }

    // METHOD :: VOID -> PROMISE({status:STRING})
    // Logs out service-side and clears local session state.
    async logout(): Promise<{ status: "logged_out" }> {
        try {
            const result = await this._client.request("POST", "/auth/logout", undefined, undefined, "none") as { status: "logged_out" };
            this._client[CLEAR_SESSION]();
            return result;
        } catch (error) {
            this._client[CLEAR_SESSION]();
            throw error;
        }
    }

    // METHOD :: forgotPasswordArgs -> PROMISE({status:STRING})
    // Requests password reset without sending a bearer credential.
    forgotPassword(args: ForgotPasswordArgs): Promise<{ status: "reset_sent" }> {
        return this._client.request(
            "POST",
            "/password/forgot",
            undefined,
            Authentication.#pick(args, ["email"]),
            "none",
        ) as Promise<{ status: "reset_sent" }>;
    }

    // METHOD :: resetPasswordArgs -> PROMISE({status:STRING})
    // Resets password through a token flow without sending a bearer credential.
    resetPassword(args: ResetPasswordArgs): Promise<{ status: "password_reset" }> {
        return this._client.request(
            "POST",
            "/password/reset",
            undefined,
            Authentication.#pick(args, ["token", "new_password", "code", "recovery_code"]),
            "none",
        ) as Promise<{ status: "password_reset" }>;
    }

    /**
     *
     * Static Methods
     *
     */

    // Static Factory Method :: userbaseClient -> authentication
    // Creates authentication operations over one client.
    static init(client: UserbaseClient): Authentication {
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

export { Authentication };
