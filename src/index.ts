// Dependencies:
export { default as UserbaseClient } from "./UserbaseClient.js";             // Core session client
export { default as UserbaseError } from "./UserbaseError.js";               // Public client error class
export { default as Authentication } from "./Authentication.js";             // Authentication operation group
export { default as AccountManagement } from "./AccountManagement.js";       // Account-management operation group
export { default as Administration } from "./Administration.js";             // Administration operation group
export { default as Authorization } from "./Authorization.js";               // Static authorization predicates

// Type dependencies:
export type * from "./types.js";                                             // Public core value and declared-operation contracts
export type * from "./Authentication.js";                                    // Public authentication argument contracts
export type * from "./AccountManagement.js";                                 // Public account-management argument contracts
export type * from "./Administration.js";                                    // Public administration argument contracts
