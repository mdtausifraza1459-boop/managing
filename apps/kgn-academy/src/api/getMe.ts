import { z } from 'zod';
import { createEndpoint } from '../server/endpoint';
import { requireAdmin } from '../server/fees';

export default createEndpoint({
  description: 'Checks whether the signed-in user is an authorised administrator',
  authenticated: true,
  inputSchema: z.object({}),
  outputSchema: z.object({ isAdmin: z.boolean(), email: z.string() }),
  execute: async ({ context }) => {
    try {
      const admin = await requireAdmin(context.user);
      return { isAdmin: true, email: admin.email };
    } catch {
      return { isAdmin: false, email: context.user?.email ?? '' };
    }
  },
});
