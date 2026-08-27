/**
 *
 * Type Declarations
 *
 */

// TYPE :: NUMBER
// Integer count of seconds since the Unix epoch.
export type timestamp = number;

// TYPE :: {access_token:STRING|NULL, claims:claims|NULL}
// Current access-token session state exposed by the client.
export interface UserbaseSession {
    access_token: string | null;      // Held bearer token, or null when no session is established
    claims: Claims | null;            // Decoded access-token claims, or null when no session is established
}

// TYPE :: {iss:STRING, aud:STRING, sub:STRING, permissions:[STRING], scoped_permissions:[STRING], group_ids:[NUMBER], scope:STRING, iat:timestamp, exp:timestamp, jti:STRING}
// Decoded JWT claim set used for presentation-time session and authorization predicates.
export interface Claims {
    iss: string;                       // Issuer identifier from the token
    aud: string;                       // Audience identifier from the token
    sub: string;                       // User identifier from the token
    permissions: string[];             // Global permission names granted to the user
    scoped_permissions: string[];      // Permission names granted only over the user's groups
    group_ids: number[];               // Group identifiers held by the user
    scope: string;                     // OAuth-style scope string from the token
    iat: timestamp;                    // Token issuance time
    exp: timestamp;                    // Token expiration time
    jti: string;                       // Token identifier
}

// TYPE :: {id:STRING, email:STRING, name:STRING|NULL, roles:[STRING], group_ids:[NUMBER], totp_enabled:BOOLEAN, email_verified:BOOLEAN}
// User profile shape returned by authentication, account, and administration operations.
export interface Profile {
    id: string;                        // Stable user identifier
    email: string;                     // Current email address
    name: string | null;               // Display name, or null when unset
    roles: string[];                   // Role names assigned directly to the user
    group_ids: number[];               // Groups the user belongs to
    totp_enabled: boolean;             // Whether TOTP second factor is enabled
    email_verified: boolean;           // Whether the current email address is verified
}

// TYPE :: {mfa_required?:false, user:profile, access_token:STRING, access_expires_at:timestamp}
// Completed authentication result that establishes a session.
export interface Authenticated {
    mfa_required?: false;              // Login discriminator; absent on refresh and MFA verification
    user: Profile;                     // Authenticated user's profile
    access_token: string;              // Access token to hold in memory
    access_expires_at: timestamp;      // Expiration timestamp reported by the service
}

// TYPE :: {mfa_required:true, mfa_token:STRING, mfa_expires_at:timestamp}
// Authentication result requiring a second-factor verification step.
export interface MFAChallenge {
    mfa_required: true;                // Login discriminator for the challenge branch
    mfa_token: string;                 // Temporary bearer token for MFA verification
    mfa_expires_at: timestamp;         // Challenge expiration timestamp
}

// TYPE :: mfaChallenge|authenticated
// Union returned by login.
export type LoginResult = MFAChallenge | Authenticated;

// TYPE :: {id:STRING, ip:STRING|NULL, user_agent:STRING|NULL, created_at:timestamp, last_used_at:timestamp|NULL, current:BOOLEAN}
// One browser session summary for the current account.
export interface SessionSummary {
    id: string;                        // Stable session identifier
    ip: string | null;                 // Last known IP address, or null when unavailable
    user_agent: string | null;         // Last known user-agent string, or null when unavailable
    created_at: timestamp;             // Session creation timestamp
    last_used_at: timestamp | null;    // Last-use timestamp, or null before reuse
    current: boolean;                  // Whether this summary is the caller's current session
}

// TYPE :: {name:STRING, permissions:[STRING], scoped:BOOLEAN, reserved:BOOLEAN}
// Role definition returned by administration operations.
export interface RoleEntry {
    name: string;                      // Role name
    permissions: string[];             // Permission names carried by the role
    scoped: boolean;                   // Whether the role grants only group-scoped authority
    reserved: boolean;                 // Whether the service owns the role definition
}

// TYPE :: {id:STRING, name:STRING, reserved:BOOLEAN}
// Permission definition returned by administration operations.
export interface PermissionEntry {
    id: string;                        // Permission identifier
    name: string;                      // Permission name
    reserved: boolean;                 // Whether the service owns the permission definition
}

// TYPE :: {id:NUMBER, name:STRING, roles:[STRING]}
// Group definition returned by administration operations.
export interface GroupEntry {
    id: number;                        // Group identifier
    name: string;                      // Group name
    roles: string[];                   // Role names assigned to the group
}

// TYPE :: {method:httpMethod, url:STRING, headers:ARRAY<STRING, STRING>, body:STRING|NULL, credentials:"include"}
// Request shape consumed by a transport.
export interface Request {
    method: HTTPMethod;                // HTTP method selected by the operation
    url: string;                       // Fully rendered request URL
    headers: Record<string, string>;   // Request headers generated by the client
    body: string | null;               // JSON body text, or null when no body is present
    credentials: "include";            // Cookie mode required by refresh-cookie endpoints
}

// TYPE :: {status:NUMBER, headers:ARRAY<STRING, STRING>, body:STRING}
// Raw response shape produced by a transport.
export interface Response {
    status: number;                    // HTTP status code returned by the service
    headers: Record<string, string>;   // Response headers exposed by the transport
    body: string;                      // Raw response body text
}

// TYPE :: "GET"|"POST"|"PUT"|"PATCH"|"DELETE"
// HTTP methods accepted by the shared request primitive.
export type HTTPMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// TYPE :: "session"|"none"|STRING
// Bearer-credential selector accepted by the shared request primitive.
export type Credential = "session" | "none" | string;

// TYPE :: {base_url?:STRING, transport?:transport, clock?:clock}
// Client construction options.
export interface Config {
    base_url?: string;                 // Service origin prefix; absent means same-origin relative paths
    transport?: Transport;             // Declared request operation; absent binds the platform fetch transport
    clock?: Clock;                     // Declared time operation; absent binds the platform clock
}

// TYPE :: {send:(request -> PROMISE(response))}
// Declared operation that performs one service request.
export interface Transport {
    // METHOD :: request -> PROMISE(response)
    // Sends one request and resolves with raw response text for any HTTP status.
    send(request: Request): Promise<Response>;
}

// TYPE :: {now:(VOID -> timestamp)}
// Declared operation that supplies current Unix time.
export interface Clock {
    // METHOD :: VOID -> timestamp
    // Returns current time in whole Unix seconds.
    now(): timestamp;
}
