// Dependencies:
import { readdirSync } from "node:fs";                            // Enumerates suite test files in stable runner order
import {
    CTGTestConsoleFormatter,                                      // Formats failed CTG pipeline states for console output
    CTGTestResult,                                                // Supplies canonical PASS status for case outcomes
} from "ctg-js-test";

// Type dependencies:
import type { CTGTestState } from "ctg-js-test";                  // State returned by each caller-owned test pipeline

/**
 *
 * Type Declarations
 *
 */

// TYPE :: "api"|"live"
// Runner suite names accepted on the command line.
type SuiteName = "api" | "live";

// TYPE :: {label:STRING, run:VOID -> PROMISE(ctgTestState)}
// One ordered CTG test case exported by a suite file.
export interface TestCase {
    label: string;                                                // Case design label printed during execution
    run: () => Promise<CTGTestState>;                             // Builds, starts, and returns the case pipeline state
}

// TYPE :: {label:STRING, skip:STRING?, cases:[testCase]}
// Suite-section manifest exported by each converted test file.
export interface TestFile {
    label: string;                                                // Suite-section label exported by the test file
    skip?: string;                                                // Whole-file skip reason; presence prevents case execution
    cases: TestCase[];                                            // Ordered cases executed sequentially by the runner
}

// TYPE :: {default:testFile}
// Dynamic import shape expected for a converted test module.
interface TestModule {
    default: TestFile;                                            // File manifest consumed by this runner
}

// TYPE :: {files:NUMBER, cases:NUMBER, passed:NUMBER, failed:NUMBER, skipped:NUMBER}
// Aggregate runner counts printed at process end.
interface Tally {
    files: number;                                                // Test files loaded by selected suites
    cases: number;                                                // Cases discovered, including file-level skips
    passed: number;                                               // Cases whose returned pipeline state passed
    failed: number;                                               // Cases whose state did not pass or whose run threw
    skipped: number;                                              // Cases skipped because their file declared skip
}

const { STATUS } = CTGTestResult;
const TEST_ROOT = new URL("./", import.meta.url);
const TEST_FILE_PATTERN = /\.test\.ts$/;
const VALID_SUITES = ["api", "live"] as const;

// FUNCTION :: STRING -> suiteName?
// Narrows one command-line argument to a supported suite name.
const suiteNameFrom = (value: string): SuiteName | null =>
    (VALID_SUITES as readonly string[]).includes(value) ? value as SuiteName : null;

// FUNCTION :: VOID -> [suiteName]?
// Parses and validates suite arguments supplied by the caller.
const requestedSuites = (): SuiteName[] | null => {
    const suites: SuiteName[] = [];

    for (const argument of process.argv.slice(2)) {
        const suite = suiteNameFrom(argument);
        if (suite === null) {
            return null;
        }
        suites.push(suite);
    }

    return suites.length === 0 ? null : suites;
};

// FUNCTION :: suiteName -> [STRING]
// Returns matching test filenames in deterministic lexical order.
const testFilesFor = (suite: SuiteName): string[] =>
    readdirSync(new URL(`${suite}/`, TEST_ROOT))
        .filter((name) => TEST_FILE_PATTERN.test(name))
        .sort((left, right) => left.localeCompare(right));

// FUNCTION :: STRING -> PROMISE(testModule)
// Imports one test file manifest from its module URL.
const importTestFile = async (moduleUrl: string): Promise<TestModule> =>
    await import(moduleUrl) as TestModule;

// FUNCTION :: tally, suiteName, STRING -> PROMISE(VOID)
// Loads and executes one converted test file sequentially.
const runTestFile = async (tally: Tally, suite: SuiteName, fileName: string): Promise<void> => {
    const filePath = `tests/${suite}/${fileName}`;
    const moduleUrl = new URL(`${suite}/${fileName}`, TEST_ROOT).href;
    const testFile = (await importTestFile(moduleUrl)).default;

    tally.files++;
    tally.cases += testFile.cases.length;

    if (testFile.skip !== undefined) {
        tally.skipped += testFile.cases.length;
        console.log(`SKIP ${filePath} :: ${testFile.label} -- ${testFile.skip}`);
        return;
    }

    for (const testCase of testFile.cases) {
        const line = `${filePath} :: ${testFile.label} :: ${testCase.label}`;

        try {
            const state = await testCase.run();
            if (state.status === STATUS.PASS) {
                tally.passed++;
                console.log(`PASS ${line}`);
                continue;
            }

            tally.failed++;
            console.log(`FAIL ${line}`);
            console.log(CTGTestConsoleFormatter.format(state));
        } catch (error) {
            tally.failed++;
            console.log(`FAIL ${line}`);
            console.error(error);
        }
    }
};

// FUNCTION :: [suiteName] -> PROMISE(tally)
// Executes all selected suites and returns the aggregate counts.
const runSuites = async (suites: SuiteName[]): Promise<Tally> => {
    const tally: Tally = { files: 0, cases: 0, passed: 0, failed: 0, skipped: 0 };

    for (const suite of suites) {
        for (const fileName of testFilesFor(suite)) {
            await runTestFile(tally, suite, fileName);
        }
    }

    return tally;
};

// FUNCTION :: VOID -> PROMISE(VOID)
// CLI entry point for the CTG-native runner.
const main = async (): Promise<void> => {
    const suites = requestedSuites();
    if (suites === null) {
        console.error("Usage: tsx tests/run.ts api [live]");
        process.exitCode = 1;
        return;
    }

    const tally = await runSuites(suites);
    console.log(`TALLY files=${tally.files} cases=${tally.cases} passed=${tally.passed} failed=${tally.failed} skipped=${tally.skipped}`);
    process.exitCode = tally.failed === 0 ? 0 : 1;
};

await main();
