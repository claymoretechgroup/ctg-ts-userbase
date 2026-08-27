// Dependencies:
import UserbaseClient from "./UserbaseClient.js";              // Client whose request primitive this category applies

// Type dependencies:
import type { IdStringArgs } from "./AccountManagement.js";    // String identifier argument shared with account operations
import type {
    GroupEntry,                                                 // Group shape returned by administration operations
    PermissionEntry,                                            // Permission shape returned by administration operations
    Profile,                                                    // User profile returned by administration operations
    RoleEntry,                                                  // Role shape returned by administration operations
} from "./types.js";

/**
 *
 * Type Declarations
 *
 */

// TYPE :: {secret:STRING, email:STRING, password:STRING}
// Arguments sent to the bootstrap administrator operation.
export interface BootstrapAdminArgs {
    secret: string;                  // Bootstrap secret accepted by the service
    email: string;                   // First administrator email address
    password: string;                // First administrator password
}

// TYPE :: {limit:NUMBER?, offset:NUMBER?}
// Paging arguments sent to user listing.
export interface AdminListUsersArgs {
    limit?: number;                  // Maximum users to return
    offset?: number;                 // User-list offset
}

// TYPE :: {email:STRING, password:STRING, name:STRING|NULL?, roles:[STRING]?, status:STRING?, email_verified:BOOLEAN?}
// Arguments sent to administrative user creation.
export interface AdminCreateUserArgs {
    email: string;                   // Email address for the new user
    password: string;                // Initial password for the new user
    name?: string | null;            // Optional display name
    roles?: string[];                // Role names assigned directly to the user
    status?: string;                 // Service-defined user status
    email_verified?: boolean;        // Whether the service should mark the email verified
}

// TYPE :: {id:STRING, name:STRING|NULL?, status:STRING?, roles:[STRING]?}
// Arguments sent to administrative user update.
export interface AdminUpdateUserArgs {
    id: string;                      // User identifier supplied in the query string
    name?: string | null;            // Replacement display name, or null to clear it
    status?: string;                 // Service-defined replacement status
    roles?: string[];                // Replacement direct role names
}

// TYPE :: {name:STRING, permissions:[STRING], scoped:BOOLEAN}
// Arguments sent to role create and update.
export interface RoleArgs {
    name: string;                    // Role name
    permissions: string[];           // Permission names carried by the role
    scoped: boolean;                 // Whether the role grants group-scoped authority
}

// TYPE :: {name:STRING}
// Arguments carrying a name value.
export interface NameArgs {
    name: string;                    // Service name supplied in query or body
}

// TYPE :: {name:STRING, new_name:STRING}
// Arguments sent to permission rename.
export interface UpdatePermissionArgs {
    name: string;                    // Existing permission name supplied in the query string
    new_name: string;                // Replacement permission name supplied in the body
}

// TYPE :: {id:NUMBER}
// Arguments carrying a numeric identifier.
export interface IdNumberArgs {
    id: number;                      // Numeric service identifier supplied in the query string
}

// TYPE :: {name:STRING, roles:[STRING]?}
// Arguments sent to group creation.
export interface CreateGroupArgs {
    name: string;                    // Group name
    roles?: string[];                // Role names assigned to the group
}

// TYPE :: {id:NUMBER, name:STRING?, roles:[STRING]?}
// Arguments sent to group update.
export interface UpdateGroupArgs {
    id: number;                      // Group identifier supplied in the query string
    name?: string;                   // Replacement group name
    roles?: string[];                // Replacement group role names
}

// TYPE :: {id:NUMBER, user_id:STRING}
// Arguments sent to group membership operations.
export interface GroupMemberArgs {
    id: number;                      // Group identifier supplied in the query string
    user_id: string;                 // User identifier supplied in the query string
}

/**
 *
 * Class
 *
 */

// Applies administration endpoint operations to a userbase client.
export default class Administration {

    /* Instance Fields */
    private readonly _client: UserbaseClient;                  // Client whose request primitive and session state this category uses

    // CONSTRUCTOR :: userbaseClient -> this
    // Creates administration operations over one client.
    constructor(client: UserbaseClient) {
        this._client = client;
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: bootstrapAdminArgs -> PROMISE(profile)
    // Bootstraps the first administrator without sending a bearer credential.
    bootstrapAdmin(args: BootstrapAdminArgs): Promise<Profile> {
        return this._client.request(
            "POST",
            "/admin/bootstrap",
            undefined,
            { ...args },
            "none",
        ) as Promise<Profile>;
    }

    // METHOD :: adminListUsersArgs -> PROMISE([profile])
    // Lists users with optional paging query fields.
    adminListUsers(args: AdminListUsersArgs): Promise<Profile[]> {
        return this._client.request("GET", "/admin/users", { ...args }) as Promise<Profile[]>;
    }

    // METHOD :: idStringArgs -> PROMISE(profile)
    // Reads an administrative user record.
    adminGetUser(args: IdStringArgs): Promise<Profile> {
        return this._client.request("GET", "/admin/user", { ...args }) as Promise<Profile>;
    }

    // METHOD :: adminCreateUserArgs -> PROMISE(profile)
    // Creates a user administratively.
    adminCreateUser(args: AdminCreateUserArgs): Promise<Profile> {
        return this._client.request(
            "POST",
            "/admin/users",
            undefined,
            { ...args },
        ) as Promise<Profile>;
    }

    // METHOD :: adminUpdateUserArgs -> PROMISE(profile)
    // Updates a user by query id.
    adminUpdateUser(args: AdminUpdateUserArgs): Promise<Profile> {
        const { id, ...body } = args;
        return this._client.request("PATCH", "/admin/user", { id }, body) as Promise<Profile>;
    }

    // METHOD :: idStringArgs -> PROMISE(VOID)
    // Deletes a user by query id.
    adminDeleteUser(args: IdStringArgs): Promise<void> {
        return this._client.request("DELETE", "/admin/user", { ...args }) as Promise<void>;
    }

    // METHOD :: VOID -> PROMISE([roleEntry])
    // Lists roles.
    listRoles(): Promise<RoleEntry[]> {
        return this._client.request("GET", "/admin/roles") as Promise<RoleEntry[]>;
    }

    // METHOD :: roleArgs -> PROMISE(roleEntry)
    // Creates a role.
    createRole(args: RoleArgs): Promise<RoleEntry> {
        return this._client.request("POST", "/admin/roles", undefined, { ...args }) as Promise<RoleEntry>;
    }

    // METHOD :: roleArgs -> PROMISE(roleEntry)
    // Updates a role by query name.
    updateRole(args: RoleArgs): Promise<RoleEntry> {
        const { name, ...body } = args;
        return this._client.request("PUT", "/admin/role", { name }, body) as Promise<RoleEntry>;
    }

    // METHOD :: nameArgs -> PROMISE(VOID)
    // Deletes a role by query name.
    deleteRole(args: NameArgs): Promise<void> {
        return this._client.request("DELETE", "/admin/role", { ...args }) as Promise<void>;
    }

    // METHOD :: VOID -> PROMISE([permissionEntry])
    // Lists permissions.
    listPermissions(): Promise<PermissionEntry[]> {
        return this._client.request("GET", "/admin/permissions") as Promise<PermissionEntry[]>;
    }

    // METHOD :: nameArgs -> PROMISE(permissionEntry)
    // Creates a permission.
    createPermission(args: NameArgs): Promise<PermissionEntry> {
        return this._client.request("POST", "/admin/permissions", undefined, { ...args }) as Promise<PermissionEntry>;
    }

    // METHOD :: updatePermissionArgs -> PROMISE(permissionEntry)
    // Updates a permission by query name.
    updatePermission(args: UpdatePermissionArgs): Promise<PermissionEntry> {
        const { name, ...body } = args;
        return this._client.request("PUT", "/admin/permission", { name }, body) as Promise<PermissionEntry>;
    }

    // METHOD :: nameArgs -> PROMISE(VOID)
    // Deletes a permission by query name.
    deletePermission(args: NameArgs): Promise<void> {
        return this._client.request("DELETE", "/admin/permission", { ...args }) as Promise<void>;
    }

    // METHOD :: VOID -> PROMISE([groupEntry])
    // Lists groups.
    listGroups(): Promise<GroupEntry[]> {
        return this._client.request("GET", "/admin/groups") as Promise<GroupEntry[]>;
    }

    // METHOD :: idNumberArgs -> PROMISE(groupEntry)
    // Reads a group by query id.
    getGroup(args: IdNumberArgs): Promise<GroupEntry> {
        return this._client.request("GET", "/admin/group", { ...args }) as Promise<GroupEntry>;
    }

    // METHOD :: createGroupArgs -> PROMISE(groupEntry)
    // Creates a group.
    createGroup(args: CreateGroupArgs): Promise<GroupEntry> {
        return this._client.request("POST", "/admin/groups", undefined, { ...args }) as Promise<GroupEntry>;
    }

    // METHOD :: updateGroupArgs -> PROMISE(groupEntry)
    // Updates a group by query id.
    updateGroup(args: UpdateGroupArgs): Promise<GroupEntry> {
        const { id, ...body } = args;
        return this._client.request("PATCH", "/admin/group", { id }, body) as Promise<GroupEntry>;
    }

    // METHOD :: idNumberArgs -> PROMISE(VOID)
    // Deletes a group by query id.
    deleteGroup(args: IdNumberArgs): Promise<void> {
        return this._client.request("DELETE", "/admin/group", { ...args }) as Promise<void>;
    }

    // METHOD :: groupMemberArgs -> PROMISE({status:STRING})
    // Adds a member to a group.
    addGroupMember(args: GroupMemberArgs): Promise<{ status: "member_added" }> {
        return this._client.request("POST", "/admin/group/member", { ...args }) as Promise<{ status: "member_added" }>;
    }

    // METHOD :: groupMemberArgs -> PROMISE(VOID)
    // Removes a member from a group.
    removeGroupMember(args: GroupMemberArgs): Promise<void> {
        return this._client.request("DELETE", "/admin/group/member", { ...args }) as Promise<void>;
    }

    /**
     *
     * Static Methods
     *
     */

    // Static Factory Method :: userbaseClient -> administration
    // Creates administration operations over one client.
    static init(client: UserbaseClient): Administration {
        return new this(client);
    }

}

export { Administration };
