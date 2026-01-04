/**
 * SCHEMA SCORER
 * 
 * WHAT IS THIS?
 * A simple validator that checks if AI output matches expected structure.
 * Think of it like JSON Schema validation or API contract testing.
 * 
 * WHY DO WE NEED THIS?
 * - AI can hallucinate extra fields
 * - AI might return malformed JSON
 * - AI could ignore the required format entirely
 * 
 * TESTING PERSPECTIVE:
 * This is your assertion layer - like:
 * - assertEquals() for traditional tests
 * - Schema validation for API tests
 * - But for unstructured AI outputs
 */

export interface ScoringResult {
  passed: boolean;
  score: number;        // 0 to 1 (0 = total failure, 1 = perfect)
  errors: string[];     // List of what went wrong
  warnings: string[];   // Non-critical issues
  actualOutput: string; // The raw AI response
}

/**
 * Check if AI output is valid JSON with expected fields
 * 
 * FOR OUR ORDER EXTRACTION EXAMPLE:
 * Expected: { "orderId": "ABC123", "amount": 99.99 }
 * 
 * FAILS IF:
 * - Not valid JSON
 * - Missing required fields
 * - Contains unexpected fields (hallucination)
 * - Field types are wrong
 */
export function scoreJsonSchema(
  aiOutput: string,
  expectedFields: string[]
): ScoringResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // STEP 1: Can we even parse it as JSON?
  // This is like checking if API returned valid JSON
  let parsedJson: any;
  try {
    parsedJson = JSON.parse(aiOutput);
  } catch (error) {
    return {
      passed: false,
      score: 0,
      errors: ["Output is not valid JSON - AI returned unstructured text"],
      warnings: [],
      actualOutput: aiOutput,
    };
  }

  // STEP 2: Is it an object (not array, not primitive)?
  if (typeof parsedJson !== "object" || Array.isArray(parsedJson) || parsedJson === null) {
    return {
      passed: false,
      score: 0.1, // At least it was valid JSON
      errors: ["Output is not a JSON object (got array or primitive)"],
      warnings: [],
      actualOutput: aiOutput,
    };
  }

  // STEP 3: Are all required fields present?
  const actualFields = Object.keys(parsedJson);
  const missingFields = expectedFields.filter(
    (field) => !actualFields.includes(field)
  );

  if (missingFields.length > 0) {
    errors.push(`Missing required fields: ${missingFields.join(", ")}`);
  }

  // STEP 4: Are there EXTRA fields? (Hallucination detection)
  // This is critical - AI might add helpful but unwanted fields like:
  // { "orderId": "X", "amount": 10, "customerName": "...", "notes": "..." }
  const extraFields = actualFields.filter(
    (field) => !expectedFields.includes(field)
  );

  if (extraFields.length > 0) {
    // This is usually a FAIL in production systems
    // Extra fields can break downstream parsing
    errors.push(
      `Unexpected fields detected (hallucination): ${extraFields.join(", ")}`
    );
  }

  // STEP 5: Basic type checking for our specific use case
  // You would customize this for your actual schema
  if (parsedJson.orderId !== undefined && typeof parsedJson.orderId !== "string") {
    errors.push("orderId must be a string");
  }

  if (parsedJson.amount !== undefined && typeof parsedJson.amount !== "number") {
    warnings.push("amount should be a number (might be a string)");
  }

  // CALCULATE SCORE
  // Perfect = 1.0
  // Each error reduces score
  const errorPenalty = errors.length * 0.3;
  const warningPenalty = warnings.length * 0.1;
  const score = Math.max(0, 1 - errorPenalty - warningPenalty);

  return {
    passed: errors.length === 0,
    score: score,
    errors: errors,
    warnings: warnings,
    actualOutput: aiOutput,
  };
}

/**
 * More lenient scorer - allows extra fields but checks required ones
 * Use this if you want to be more forgiving to AI hallucinations
 */
export function scoreJsonSchemaLenient(
  aiOutput: string,
  expectedFields: string[]
): ScoringResult {
  const result = scoreJsonSchema(aiOutput, expectedFields);

  // Remove the "extra fields" error
  result.errors = result.errors.filter(
    (err) => !err.includes("Unexpected fields")
  );

  // Move extra fields to warnings instead
  if (result.actualOutput) {
    try {
      const parsed = JSON.parse(result.actualOutput);
      const actualFields = Object.keys(parsed);
      const extraFields = actualFields.filter(
        (field) => !expectedFields.includes(field)
      );

      if (extraFields.length > 0) {
        result.warnings.push(
          `AI added extra fields: ${extraFields.join(", ")} (allowed but noted)`
        );
      }
    } catch {
      // Already handled in main scorer
    }
  }

  // Recalculate score and pass/fail
  result.passed = result.errors.length === 0;
  const warningPenalty = result.warnings.length * 0.1;
  result.score = Math.max(0, 1 - warningPenalty);

  return result;
}

/**
 * Helper: Pretty print scoring results for test reports
 * 
 * USE THIS IN YOUR TEST OUTPUT:
 * console.log(formatScoringResult(result));
 */
export function formatScoringResult(result: ScoringResult): string {
  const status = result.passed ? "✅ PASS" : "❌ FAIL";
  const scorePercent = (result.score * 100).toFixed(0);

  let output = `\n${status} (Score: ${scorePercent}%)\n`;
  output += `${"=".repeat(50)}\n`;

  if (result.errors.length > 0) {
    output += `\n🔴 ERRORS:\n`;
    result.errors.forEach((err) => {
      output += `   - ${err}\n`;
    });
  }

  if (result.warnings.length > 0) {
    output += `\n⚠️  WARNINGS:\n`;
    result.warnings.forEach((warn) => {
      output += `   - ${warn}\n`;
    });
  }

  output += `\n📄 AI OUTPUT:\n${result.actualOutput}\n`;
  output += `${"=".repeat(50)}\n`;

  return output;
}

/**
 * FOR QA ENGINEERS:
 * 
 * How to use this:
 * 
 * 1. Define your expected schema (e.g., ["orderId", "amount"])
 * 2. Get AI output from your test
 * 3. Score it: scoreJsonSchema(aiOutput, expectedFields)
 * 4. Assert: result.passed === true
 * 5. Log failures for investigation
 * 
 * STRICT vs LENIENT:
 * - Use strict when downstream systems expect exact schema
 * - Use lenient during development/debugging
 * 
 * COMMON FAILURES:
 * - AI returns explanation text instead of JSON
 * - AI wraps JSON in markdown code blocks
 * - AI adds helpful fields you didn't ask for
 * - AI capitalizes field names differently
 * 
 * Each failure teaches you how to improve your prompt!
 */
