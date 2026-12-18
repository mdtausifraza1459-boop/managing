import { z } from 'zod';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  code: ErrorCode;
  userFacingMessage?: string;

  constructor(options: { code: ErrorCode; message: string; userFacingMessage?: string });
  constructor(message: string, code?: ErrorCode);
  constructor(
    optionsOrMessage: { code: ErrorCode; message: string; userFacingMessage?: string } | string,
    legacyCode?: ErrorCode
  ) {
    if (typeof optionsOrMessage === 'string') {
      super(optionsOrMessage);
      this.code = legacyCode ?? 'INTERNAL_ERROR';
    } else {
      super(optionsOrMessage.message);
      this.code = optionsOrMessage.code;
      this.userFacingMessage = optionsOrMessage.userFacingMessage;
    }
    this.name = 'AppError';
  }
}

export type EndpointUser = {
  id: string;
  email: string;
  roles: string[];
};

export interface RequestContext {
  user?: EndpointUser;
}

export interface EndpointConfig<TInputSchema extends z.ZodTypeAny, TOutput> {
  description?: string;
  authenticated?: boolean;
  inputSchema: TInputSchema;
  outputSchema?: z.ZodTypeAny;
  execute: (args: {
    input: z.infer<TInputSchema>;
    context: RequestContext;
  }) => Promise<TOutput>;
}

export function createEndpoint<TInputSchema extends z.ZodTypeAny, TOutput>(
  config: EndpointConfig<TInputSchema, TOutput>
) {
  return {
    description: config.description,
    authenticated: config.authenticated,
    inputSchema: config.inputSchema,
    outputSchema: config.outputSchema,
    execute: async ({ input, context }: { input: unknown; context: RequestContext }): Promise<TOutput> => {
      const parsed = config.inputSchema.safeParse(input ?? {});
      if (!parsed.success) {
        const msg = parsed.error.issues.map((i) => i.message).join('; ') || 'Invalid request input.';
        throw new AppError({ code: 'BAD_REQUEST', message: msg, userFacingMessage: msg });
      }
      return config.execute({ input: parsed.data, context });
    },
  };
}
