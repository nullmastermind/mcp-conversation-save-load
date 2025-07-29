import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as fs from "fs-extra";
import * as path from "path";
import * as os from "os";

// Input validation schemas
const conversationIdSchema = z
  .string()
  .min(1, "Conversation ID cannot be empty")
  .max(100, "Conversation ID too long")
  .regex(
    /^[a-zA-Z0-9\-_]+$/,
    "Conversation ID must contain only alphanumeric characters, hyphens, and underscores",
  )
  .describe("Unique conversation identifier");

const summaryContentSchema = z
  .string()
  .min(1, "Summary content cannot be empty")
  .max(10000, "Summary content too long")
  .describe("Conversation summary content");

// Security-hardened path validation and construction
function createSecurePath(conversationId: string): string {
  // Input sanitization (prevent path traversal)
  const sanitizedId = conversationId.replace(/[^a-zA-Z0-9\-_]/g, "");

  // Construct base directory path
  const baseDir = path.join(os.homedir(), ".mcp-conversation-save-load");

  // Create filename with .txt extension
  const filename = `${sanitizedId}.txt`;

  // Join paths securely
  const fullPath = path.join(baseDir, filename);

  // Security validation: ensure path is within base directory
  const normalizedPath = path.normalize(fullPath);
  const normalizedBase = path.normalize(baseDir);

  if (!normalizedPath.startsWith(normalizedBase)) {
    throw new Error("Invalid path: potential directory traversal detected");
  }

  return normalizedPath;
}

// Create MCP server
const server = new McpServer({
  name: "mcp-conversation-save-load",
  version: "1.0.0",
});

// Register save conversation tool
server.registerTool(
  "save-conversation",
  {
    title: "Save Conversation",
    description: "Save conversation summary to local storage",
    inputSchema: {
      conversationId: conversationIdSchema,
      summary: summaryContentSchema,
    },
  },
  async ({ conversationId, summary }) => {
    try {
      const filePath = createSecurePath(conversationId);

      // Ensure directory exists (fs-extra handles this securely)
      await fs.ensureFile(filePath);

      // Write content to file
      await fs.writeFile(filePath, summary, "utf8");

      return {
        content: [
          {
            type: "text",
            text: `Conversation saved successfully with ID: ${conversationId}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error saving conversation: ${error instanceof Error ? error.message : "Unknown error"}`,
          },
        ],
      };
    }
  },
);

// Register load conversation tool
server.registerTool(
  "load-conversation",
  {
    title: "Load Conversation",
    description: "Load conversation summary from local storage",
    inputSchema: {
      conversationId: conversationIdSchema,
    },
  },
  async ({ conversationId }) => {
    try {
      const filePath = createSecurePath(conversationId);

      // Check if file exists
      const exists = await fs.pathExists(filePath);
      if (!exists) {
        return {
          content: [
            {
              type: "text",
              text: `Conversation with ID '${conversationId}' not found`,
            },
          ],
        };
      }

      // Read file content
      const content = (await fs.readFile(filePath)).toString("utf-8");

      return {
        content: [
          {
            type: "text",
            text: content,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error loading conversation: ${error instanceof Error ? error.message : "Unknown error"}`,
          },
        ],
      };
    }
  },
);

// Start the server with stdio transport
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.log("MCP server is running...");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
