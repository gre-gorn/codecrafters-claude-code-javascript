import OpenAI from "openai";
import { readFileSync } from 'fs';

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const messagesArray = [{
    role: "user", content: "Summarize the README for me."
  }];

  let finalContent = null;

  while (true) {
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages: messagesArray,
      tools: [
        {
          "type": "function",
          "function": {
            "name": "Read",
            "description": "Read and return the contents of a file",
            "parameters": {
              "type": "object",
              "properties": {
                "file_path": {
                  "type": "string",
                  "description": "The path to the file to read"
                }
              },
              "required": ["file_path"]
            }
          }
        }
      ]
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    if (response.choices.length > 0) {
      const message = response.choices[0].message;

      messagesArray.push({
        role: message.role,
        content: message.content,
        tool_calls: message.tool_calls,
      });

      if (!message.tool_calls || message.tool_calls.length === 0) {
        finalContent = message.content;
        break;
      }

      for (const toolCall of message.tool_calls) {
        const functionName = toolCall.function.name;
        const rawArgs = toolCall.function.arguments;
        const args = JSON.parse(rawArgs);
        const filePath = args.file_path;
        const data = readFileSync(filePath, 'utf8');

        messagesArray.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: data,
        });
      }

    }
  }

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");

  console.log(finalContent);
}

main();
