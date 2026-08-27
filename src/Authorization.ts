// Type dependencies:
import type { Claims } from "./types.js";       // Claim sets evaluated by authorization predicates

/**
 *
 * Type Declarations
 *
 */

// TYPE :: partialClaims & ARRAY<STRING, UNKNOWN>
// Loose claim-map view used so malformed claim sets grant no authority.
type ClaimMap = Partial<Claims> & Record<string, unknown>;

/**
 *
 * Class
 *
 */

// Evaluates permission predicates over supplied claims without client state.
export default class Authorization {

    // CONSTRUCTOR :: VOID -> this
    // Prevents instance construction; authorization is exposed as static predicates only.
    private constructor() {}

    /**
     *
     * Static Methods
     *
     */

    // METHOD :: claims|NULL, STRING -> BOOLEAN
    // Checks only the global permission list for an exact permission.
    static hasPermission(claims: Claims | null, permission: string): boolean {
        const claimMap = claims as ClaimMap | null;

        return Array.isArray(claimMap?.permissions) && claimMap.permissions.includes(permission);
    }

    // METHOD :: claims|NULL, STRING -> BOOLEAN
    // Checks global and scoped permission lists for an exact permission.
    static hasPermissionInAnyForm(claims: Claims | null, permission: string): boolean {
        const claimMap = claims as ClaimMap | null;

        return Authorization.hasPermission(claims, permission) ||
            (Array.isArray(claimMap?.scoped_permissions) && claimMap.scoped_permissions.includes(permission));
    }

    // METHOD :: claims|NULL, STRING, [NUMBER] -> BOOLEAN
    // Checks global authority or scoped authority over intersecting groups.
    static hasPermissionOver(claims: Claims | null, permission: string, targetGroupIds: number[]): boolean {
        const claimMap = claims as ClaimMap | null;

        if (Authorization.hasPermission(claims, permission)) {
            return true;
        }

        if (!Array.isArray(claimMap?.scoped_permissions) || !claimMap.scoped_permissions.includes(permission)) {
            return false;
        }

        if (!Array.isArray(claimMap?.group_ids) || !Array.isArray(targetGroupIds)) {
            return false;
        }

        if (claimMap.group_ids.length === 0 || targetGroupIds.length === 0) {
            return false;
        }

        return targetGroupIds.some((id) => claimMap.group_ids?.includes(id) === true);
    }
}

export { Authorization };
