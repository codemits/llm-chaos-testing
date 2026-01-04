import OpenAI from "openai";

/**
 * AZURE OPENAI CLIENT
 * 
 * WHY AZURE INSTEAD OF PUBLIC OPENAI?
 * - Enterprise compliance (data stays in your region)
 * - SLA guarantees for production systems
 * - Integration with Azure security/monitoring
 * - Common in regulated industries (healthcare, finance)
 * 
 * This client is intentionally simple - just sends a prompt and gets text back.
 * No streaming, no function calling, no complexity.
 */

export interface AzureOpenAIConfig {
  endpoint: string;       // e.g., "https://your-resource.openai.azure.com/"
  apiKey: string;         // Azure API key (not OpenAI key!)
  deploymentName: string; // Your GPT-4 deployment name in Azure
}

export class AzureOpenAIService {
  private client: OpenAI;
  private deploymentName: string;

  constructor(config: AzureOpenAIConfig) {
    // Initialize the Azure OpenAI client
    // NOTE: This uses Azure-specific authentication, not OpenAI's API key
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: `${config.endpoint}openai/deployments/${config.deploymentName}`,
      defaultQuery: { 'api-version': '2024-08-01-preview' },
      defaultHeaders: { 'api-key': config.apiKey },
    });
    this.deploymentName = config.deploymentName;
  }

  /**
   * Send a prompt to Azure OpenAI and get a response
   * 
   * WHY THIS MATTERS FOR TESTING:
   * - Each call is stateless (no conversation memory)
   * - Response can vary even with same prompt (non-deterministic)
   * - This is why we need chaos testing - behavior isn't predictable
   * 
   * @param prompt - The instruction/question for the AI
   * @returns The AI's text response
   */
  async generateResponse(prompt: string): Promise<string> {
    try {
      // Call Azure OpenAI with minimal settings
      const result = await this.client.chat.completions.create({
        model: this.deploymentName,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        max_completion_tokens: 500, // Limit response length
      });

      // Extract the text from the response
      const response = result.choices[0]?.message?.content || "";
      
      return response.trim();
    } catch (error) {
      // In production, you'd log this to your monitoring system
      throw new Error(`Azure OpenAI call failed: ${error}`);
    }
  }

  /**
   * Helper for QA: Test if the Azure OpenAI connection works
   * Use this in your test setup phase
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.generateResponse("Say 'OK'");
      return true;
    } catch (error) {
      console.error("Azure OpenAI health check failed:", error);
      return false;
    }
  }
}

/**
 * Factory function to create client from environment variables
 * 
 * USAGE IN TESTS:
 * const client = createAzureClientFromEnv();
 */
export function createAzureClientFromEnv(): AzureOpenAIService {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const apiKey = process.env.AZURE_OPENAI_API_KEY;
  const deploymentName = process.env.AZURE_OPENAI_DEPLOYMENT_NAME;

  if (!endpoint || !apiKey || !deploymentName) {
    throw new Error(
      "Missing required environment variables:\n" +
      "- AZURE_OPENAI_ENDPOINT\n" +
      "- AZURE_OPENAI_API_KEY\n" +
      "- AZURE_OPENAI_DEPLOYMENT_NAME\n" +
      "See README.md for setup instructions"
    );
  }

  return new AzureOpenAIService({
    endpoint,
    apiKey,
    deploymentName,
  });
}
