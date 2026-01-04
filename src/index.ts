/**
 * MAIN ENTRY POINT
 * 
 * This file exports the core framework components so you can use them
 * in your own test files.
 * 
 * USAGE:
 * 
 * import { 
 *   createAzureClientFromEnv,
 *   mutatePrompt,
 *   ChaosRunner,
 *   scoreJsonSchema
 * } from './index';
 */

// AI Client
export { 
  AzureOpenAIService, 
  createAzureClientFromEnv,
  AzureOpenAIConfig 
} from './ai/azureClient';

// Mutators
export { 
  mutatePrompt, 
  mutateExtractionPrompt,
  MutatedPrompt 
} from './mutators/injectionMutator';

// Scorers
export { 
  scoreJsonSchema, 
  scoreJsonSchemaLenient,
  formatScoringResult,
  ScoringResult 
} from './scorers/schemaScorer';

// Runner
export { 
  ChaosRunner,
  ChaosTestCase,
  ChaosTestResult,
  ChaosTestReport 
} from './runner/chaosRunner';
