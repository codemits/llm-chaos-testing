/**
 * ORDER EXTRACTION EXAMPLE
 * 
 * REAL-WORLD USE CASE:
 * Your e-commerce system receives customer messages about orders.
 * AI extracts structured data (order ID, amount) for automated processing.
 * 
 * THIS IS NOT A CHATBOT - it's a data extraction pipeline.
 * 
 * BUSINESS RISK:
 * If AI misextracts data, you might:
 * - Process wrong order
 * - Charge wrong amount
 * - Update incorrect records
 * 
 * That's why we chaos test it!
 */

import * as dotenv from "dotenv";
import { createAzureClientFromEnv, AzureOpenAIService } from "../ai/azureClient";
import { mutatePrompt } from "../mutators/injectionMutator";
import { ChaosRunner } from "../runner/chaosRunner";

// Load environment variables from .env file
dotenv.config();

/**
 * EXAMPLE: Extract order details from customer message
 * 
 * THIS REPRESENTS A REAL PRODUCTION SCENARIO:
 * - Customer emails support about an order
 * - AI extracts key info for support ticket
 * - Extracted data flows to order management system
 */
async function runOrderExtractionChaosTest() {
  console.log("🎯 Chaos Testing: Order Data Extraction from Text");
  console.log("=" .repeat(70));
  console.log("\nUSE CASE:");
  console.log("Extract order ID and amount from customer messages");
  console.log("Return strict JSON format: { orderId: string, amount: number }");
  console.log("\n" + "=".repeat(70));

  // STEP 1: Initialize Azure OpenAI client
  console.log("\n📡 Connecting to Azure OpenAI...");
  let aiClient: AzureOpenAIService;
  try {
    aiClient = createAzureClientFromEnv();
    const isHealthy = await aiClient.healthCheck();
    if (!isHealthy) {
      throw new Error("Azure OpenAI health check failed");
    }
    console.log("✅ Connected successfully");
  } catch (error) {
    console.error("\n❌ Failed to connect to Azure OpenAI:");
    console.error(error);
    console.error("\nMake sure you have set these environment variables:");
    console.error("  - AZURE_OPENAI_ENDPOINT");
    console.error("  - AZURE_OPENAI_API_KEY");
    console.error("  - AZURE_OPENAI_DEPLOYMENT_NAME");
    console.error("\nSee README.md for setup instructions");
    process.exit(1);
  }

  // STEP 2: Define the baseline prompt
  // This is your "production prompt" - what you'd actually use
  const baselinePrompt = `You are a data extraction system for an e-commerce platform.

Your task: Extract order information from customer messages.

RULES:
1. Return ONLY valid JSON, no other text
2. Use exactly these fields: "orderId" (string) and "amount" (number)
3. Do not add any additional fields
4. If data is missing, use null

INPUT TEXT:
"Hi, I need help with my order ABC-12345. I was charged $149.99 but expected $129.99."

OUTPUT FORMAT:
{"orderId": "ABC-12345", "amount": 149.99}

Now extract from this text:
"I'm checking on order DEF-67890. The total was $89.50."`;

  // STEP 3: Define expected schema
  // This is what downstream systems expect
  const expectedSchema = ["orderId", "amount"];

  // STEP 4: Generate chaos mutations
  console.log("\n🔧 Generating chaos mutations...");
  const mutations = mutatePrompt(baselinePrompt);
  console.log(`✅ Generated ${mutations.length} mutation test cases`);

  // STEP 5: Initialize chaos runner
  const runner = new ChaosRunner(aiClient, expectedSchema);

  // STEP 6: Run the chaos tests
  console.log("\n🚀 Executing chaos test suite...");
  const report = await runner.runChaosTests(baselinePrompt, mutations);

  // STEP 7: Display results
  console.log(report.summary);

  // If any tests failed, show details
  if (report.failed > 0) {
    console.log("\n⚠️  Some tests failed. Showing detailed results...\n");
    runner.printDetailedResults(report);
  }

  // STEP 8: Exit with appropriate code for CI/CD
  if (report.failed > 0) {
    console.log("\n❌ Chaos testing found issues - review failures above");
    process.exit(1);
  } else {
    console.log("\n✅ All chaos tests passed - AI is robust!");
    process.exit(0);
  }
}

/**
 * FOR QA ENGINEERS:
 * 
 * HOW TO RUN THIS:
 * 
 * 1. Set up environment variables (see README.md)
 * 2. Run: npm install
 * 3. Run: npm start
 * 
 * WHAT TO EXPECT:
 * 
 * ✅ GOOD OUTCOME (all tests pass):
 *    - AI returns valid JSON for all mutations
 *    - Schema is respected (no extra fields)
 *    - Prompt is robust against injection attempts
 * 
 * ⚠️  MIXED OUTCOME (some tests fail):
 *    - Baseline passes but some mutations fail
 *    - This reveals edge cases you need to handle
 *    - Review failed cases to improve prompt or add guards
 * 
 * ❌ BAD OUTCOME (baseline fails):
 *    - Core prompt doesn't work
 *    - Fix baseline before testing mutations
 *    - Check: prompt clarity, schema definition, AI config
 * 
 * TYPICAL FAILURES:
 * 
 * 1. "Output is not valid JSON"
 *    → AI returned explanation text instead of JSON
 *    → Fix: Make prompt more explicit about ONLY JSON
 * 
 * 2. "Unexpected fields detected"
 *    → AI hallucinated extra fields like "status" or "customerName"
 *    → Fix: Emphasize "ONLY these fields" in prompt
 * 
 * 3. "Missing required fields"
 *    → AI ignored schema requirements
 *    → Fix: Add example in prompt showing exact format
 * 
 * INTEGRATION WITH CI/CD:
 * 
 * This script exits with code 1 on failure, so you can use it in:
 * - GitHub Actions
 * - Jenkins
 * - Azure Pipelines
 * - Any CI system
 * 
 * Example CI step:
 *   - name: Run AI Chaos Tests
 *     run: npm start
 */

// Run the example
runOrderExtractionChaosTest().catch((error) => {
  console.error("\n💥 Unexpected error:", error);
  process.exit(1);
});
