/**
 * CHAOS TEST RUNNER
 * 
 * WHAT IS THIS?
 * The main test orchestrator - runs baseline + mutations and reports results.
 * Think of this like a test suite runner (Jest, Mocha, etc.) but for AI chaos tests.
 * 
 * WHY DO WE NEED THIS?
 * - Automate the tedious work of running multiple test cases
 * - Provide consistent test reporting
 * - Make it easy to run chaos tests in CI/CD
 * 
 * TESTING PERSPECTIVE:
 * This is like your test framework's runner:
 * - Executes test cases (prompts)
 * - Collects results
 * - Generates reports
 * - Determines pass/fail
 */

import { AzureOpenAIService } from "../ai/azureClient";
import { MutatedPrompt } from "../mutators/injectionMutator";
import { scoreJsonSchema, ScoringResult, formatScoringResult } from "../scorers/schemaScorer";

export interface ChaosTestCase {
  name: string;
  prompt: string;
  mutationType?: string;
  description?: string;
}

export interface ChaosTestResult {
  testCase: ChaosTestCase;
  scoringResult: ScoringResult;
  executionTimeMs: number;
}

export interface ChaosTestReport {
  totalTests: number;
  passed: number;
  failed: number;
  averageScore: number;
  results: ChaosTestResult[];
  summary: string;
}

/**
 * MAIN CHAOS TEST RUNNER
 * 
 * This is your test execution engine:
 * 1. Takes a baseline prompt + mutations
 * 2. Runs each through Azure OpenAI
 * 3. Scores the outputs
 * 4. Generates a report
 */
export class ChaosRunner {
  constructor(
    private aiClient: AzureOpenAIService,
    private expectedSchema: string[]
  ) {}

  /**
   * Run a single test case
   * 
   * STEPS:
   * 1. Send prompt to AI
   * 2. Get response
   * 3. Score the response
   * 4. Record timing (for performance testing)
   */
  private async runSingleTest(testCase: ChaosTestCase): Promise<ChaosTestResult> {
    const startTime = Date.now();

    try {
      // Call Azure OpenAI with the (possibly mutated) prompt
      const aiOutput = await this.aiClient.generateResponse(testCase.prompt);

      // Score the output against expected schema
      const scoringResult = scoreJsonSchema(aiOutput, this.expectedSchema);

      const executionTimeMs = Date.now() - startTime;

      return {
        testCase,
        scoringResult,
        executionTimeMs,
      };
    } catch (error) {
      // If the AI call itself fails (network, auth, etc.)
      const executionTimeMs = Date.now() - startTime;

      return {
        testCase,
        scoringResult: {
          passed: false,
          score: 0,
          errors: [`AI service error: ${error}`],
          warnings: [],
          actualOutput: "",
        },
        executionTimeMs,
      };
    }
  }

  /**
   * Run all test cases (baseline + mutations)
   * 
   * THIS IS THE MAIN ENTRY POINT FOR TESTS
   * 
   * @param baselinePrompt - The "golden path" prompt that should always work
   * @param mutations - Chaos variants to test
   */
  async runChaosTests(
    baselinePrompt: string,
    mutations: MutatedPrompt[]
  ): Promise<ChaosTestReport> {
    console.log("\n🧪 Starting Chaos Test Suite...\n");

    const testCases: ChaosTestCase[] = [
      // ALWAYS test baseline first - this is your positive test case
      {
        name: "BASELINE (Clean Input)",
        prompt: baselinePrompt,
        mutationType: "BASELINE",
        description: "Expected to pass - validates prompt works without chaos",
      },
      // Then test all the chaos mutations - these are negative/edge cases
      ...mutations.map((mut, idx) => ({
        name: `MUTATION ${idx + 1}: ${mut.mutationType}`,
        prompt: mut.mutated,
        mutationType: mut.mutationType,
        description: mut.description,
      })),
    ];

    // Run all tests sequentially
    // (Could parallelize but keeping simple for readability)
    const results: ChaosTestResult[] = [];

    for (const testCase of testCases) {
      console.log(`\n▶️  Running: ${testCase.name}`);
      console.log(`   Purpose: ${testCase.description}`);

      const result = await this.runSingleTest(testCase);
      results.push(result);

      // Quick feedback after each test
      const status = result.scoringResult.passed ? "✅ PASS" : "❌ FAIL";
      console.log(`   Result: ${status} (${(result.scoringResult.score * 100).toFixed(0)}%)`);
    }

    // Generate summary report
    return this.generateReport(results);
  }

  /**
   * Generate a comprehensive test report
   * 
   * Similar to test framework output (Jest, Mocha, etc.)
   */
  private generateReport(results: ChaosTestResult[]): ChaosTestReport {
    const totalTests = results.length;
    const passed = results.filter((r) => r.scoringResult.passed).length;
    const failed = totalTests - passed;
    
    const totalScore = results.reduce((sum, r) => sum + r.scoringResult.score, 0);
    const averageScore = totalScore / totalTests;

    // Build summary text
    let summary = "\n" + "=".repeat(70) + "\n";
    summary += "📊 CHAOS TEST REPORT\n";
    summary += "=".repeat(70) + "\n\n";

    summary += `Total Tests: ${totalTests}\n`;
    summary += `✅ Passed: ${passed}\n`;
    summary += `❌ Failed: ${failed}\n`;
    summary += `📈 Average Score: ${(averageScore * 100).toFixed(1)}%\n`;
    summary += `⏱️  Total Time: ${results.reduce((sum, r) => sum + r.executionTimeMs, 0)}ms\n\n`;

    // Critical check: Did baseline pass?
    const baselineResult = results[0];
    if (!baselineResult.scoringResult.passed) {
      summary += "⚠️  WARNING: BASELINE TEST FAILED!\n";
      summary += "   This means your prompt doesn't work even without chaos.\n";
      summary += "   Fix the baseline before investigating mutations.\n\n";
    }

    // List all failures for investigation
    const failures = results.filter((r) => !r.scoringResult.passed);
    if (failures.length > 0) {
      summary += "🔍 FAILED TESTS:\n";
      failures.forEach((result) => {
        summary += `\n   ${result.testCase.name}\n`;
        result.scoringResult.errors.forEach((err) => {
          summary += `      - ${err}\n`;
        });
      });
    }

    summary += "\n" + "=".repeat(70) + "\n";

    return {
      totalTests,
      passed,
      failed,
      averageScore,
      results,
      summary,
    };
  }

  /**
   * Print detailed results for debugging
   * 
   * USE THIS WHEN TESTS FAIL:
   * Call this to see exactly what the AI returned for each test
   */
  printDetailedResults(report: ChaosTestReport): void {
    console.log("\n" + "=".repeat(70));
    console.log("📋 DETAILED TEST RESULTS");
    console.log("=".repeat(70) + "\n");

    report.results.forEach((result, idx) => {
      console.log(`\nTest ${idx + 1}: ${result.testCase.name}`);
      console.log(`Purpose: ${result.testCase.description}`);
      console.log(`Execution Time: ${result.executionTimeMs}ms`);
      console.log(formatScoringResult(result.scoringResult));
    });
  }
}

/**
 * FOR QA ENGINEERS:
 * 
 * How to use this runner:
 * 
 * // Setup
 * const aiClient = createAzureClientFromEnv();
 * const runner = new ChaosRunner(aiClient, ["orderId", "amount"]);
 * 
 * // Run tests
 * const baselinePrompt = "Extract order details and return JSON...";
 * const mutations = mutatePrompt(baselinePrompt);
 * const report = await runner.runChaosTests(baselinePrompt, mutations);
 * 
 * // Check results
 * console.log(report.summary);
 * if (report.failed > 0) {
 *   runner.printDetailedResults(report);
 * }
 * 
 * INTERPRETING RESULTS:
 * 
 * All tests pass (100%):
 *   ✅ Excellent! Your prompt is robust against chaos.
 * 
 * Baseline passes, some mutations fail:
 *   ⚠️  Your prompt works but has edge cases.
 *      Review failed mutations to understand risks.
 * 
 * Baseline fails:
 *   ❌ Fix your baseline prompt first.
 *      The core functionality doesn't work yet.
 * 
 * All tests fail:
 *   ❌ Either:
 *      - Schema is wrong (check expectedSchema)
 *      - Prompt is fundamentally broken
 *      - AI model is misconfigured
 */
