import OpenAI from "openai";
import { readFileSync, writeFileSync } from 'fs';
import { exec as execCb } from "child_process";
import { promisify } from "util";

const exec = promisify(execCb);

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
    role: "user", content: prompt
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
        },
        {
          "type": "function",
          "function": {
            "name": "Write",
            "description": "Write content to a file",
            "parameters": {
              "type": "object",
              "required": ["file_path", "content"],
              "properties": {
                "file_path": {
                  "type": "string",
                  "description": "The path of the file to write to"
                },
                "content": {
                  "type": "string",
                  "description": "The content to write to the file"
                }
              }
            }
          }
        },
        {
          "type": "function",
          "function": {
            "name": "Bash",
            "description": "Execute a shell command",
            "parameters": {
              "type": "object",
              "required": ["command"],
              "properties": {
                "command": {
                  "type": "string",
                  "description": "The command to execute"
                }
              }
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

        if (functionName === "Read") {
          const data = readFileSync(filePath, 'utf8');
          messagesArray.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: data,
          });
        }

        if (functionName === "Write") {
          const fileContent = args.content;
          writeFileSync(filePath, fileContent, {
            encoding: 'utf8',
            flag: 'w'
          });
          messagesArray.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: fileContent,
          });
        }

        if (functionName === "Bash") {
          try {
            const { stdout, stderr } = await exec(args.command);

            messagesArray.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: stdout || stderr || "",
            });
          }
          catch (error) {
            messagesArray.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: error.stderr || error.message,
            });
          }
        }


      }

    }
  }

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");

  console.log(finalContent);
}

main();
