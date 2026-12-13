import { type FunctionDeclaration, Type } from '@google/genai';
import { streamChatbotBrain } from './chatbotBrain.ts';
import { type AttachmentInput, formatZoraError, type HistoryTurn, type ToolExecutionResult } from './sharedClient.ts';
import { type SharedKnowledgeContext } from './sharedKnowledge.ts';
import { runVisionFileBrain } from './visionFileBrain.ts';

export const ROUTER_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'transform_file',
    description:
      'Delegate to Vision/File Brain when the user attaches a file/document/code/spreadsheet and asks to edit, convert, clean, reformat, translate, or return an edited downloadable file.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        instruction: {
          type: Type.STRING,
          description: 'Exact transformation or edit instructions.',
        },
        outputFilename: {
          type: Type.STRING,
          description: 'Target filename with extension (e.g., cleaned.csv, report.md, fixed.ts).',
        },
      },
      required: ['instruction', 'outputFilename'],
    },
  },
];

export async function routeChatRequest(params: {
  message: string;
  history: HistoryTurn[];
  attachments: AttachmentInput[];
  thinkingMode: boolean;
  useSearch: boolean;
  analyzeCode?: boolean;
  knowledge: SharedKnowledgeContext;
  onEvent: (payload: Record<string, unknown>) => void;
}): Promise<void> {
  const executeTool = async (
    name: string,
    args: Record<string, unknown>,
  ): Promise<ToolExecutionResult> => {
    const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (name === 'transform_file') {
      try {
        if (!params.attachments.length) {
          return { toolResultText: 'No attached file was provided to transform.' };
        }
        const transformed = await runVisionFileBrain({
          instruction: String(args.instruction || params.message),
          attachments: params.attachments,
          transformToDownload: true,
          outputFilename: String(args.outputFilename || 'edited-file.txt'),
        });
        return {
          toolResultText: `Transformed file ready as "${transformed.suggestedFilename}": ${transformed.summary}`,
          mediaEvent: {
            type: 'media',
            media: {
              id,
              kind: 'file',
              title: transformed.suggestedFilename || 'edited-file.txt',
              filename: transformed.suggestedFilename || 'edited-file.txt',
              mimeType: transformed.mimeType || 'text/plain;charset=utf-8',
              fileContent: transformed.transformedContent || '',
              summary: transformed.summary,
              prompt: String(args.instruction || params.message),
              status: 'ready',
            },
          },
        };
      } catch (err) {
        const formatted = formatZoraError(err, 'file');
        return {
          toolResultText: `File edit failed: ${formatted.message}`,
          mediaErrorEvent: {
            type: 'media_error',
            media: {
              id,
              kind: 'file',
              title: String(args.outputFilename || 'Edited File'),
              prompt: String(args.instruction || params.message),
              status: 'error',
              error: formatted.message,
            },
          },
        };
      }
    }

    return { toolResultText: `Unknown tool: ${name}` };
  };

  await streamChatbotBrain({
    message: params.message,
    history: params.history,
    attachments: params.attachments,
    thinkingMode: params.thinkingMode,
    useSearch: false,
    analyzeCode: Boolean(params.analyzeCode),
    knowledge: params.knowledge,
    tools: [{ functionDeclarations: ROUTER_TOOL_DECLARATIONS }],
    onEvent: params.onEvent,
    onExecuteTool: executeTool,
  });
}
