// Type dependencies:
import type {
    Clock,                           // Declared operation contract implemented by the test double
    timestamp,                       // Unix-second timestamp returned by the test double
} from "../../src/types.js";

/**
 *
 * Class
 *
 */

// Supplies a mutable deterministic clock for conformance tests.
export default class FixedClock implements Clock {

    /* Instance Fields */
    private _timestamp: timestamp;    // Current timestamp returned by now()

    // CONSTRUCTOR :: timestamp -> this
    // Creates a clock pinned to the supplied timestamp.
    constructor(timestamp: timestamp) {
        this._timestamp = timestamp;
    }

    /**
     *
     * Instance Methods
     *
     */

    // METHOD :: VOID -> timestamp
    // Returns the current fixed timestamp.
    now(): timestamp {
        return this._timestamp;
    }

    // METHOD :: timestamp -> VOID
    // Replaces the current fixed timestamp.
    set(timestamp: timestamp): void {
        this._timestamp = timestamp;
    }

    /**
     *
     * Static Methods
     *
     */

    // Static Factory Method :: timestamp -> fixedClock
    // Creates a clock pinned to the supplied timestamp.
    static init(timestamp: timestamp): FixedClock {
        return new this(timestamp);
    }
}

export { FixedClock };
