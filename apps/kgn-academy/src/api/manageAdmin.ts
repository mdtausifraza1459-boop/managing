import { z } from 'zod';
import { createEndpoint } from '../server/endpoint';
import { db } from '../server/db';
import { requireAdmin, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Adds or removes a fee administrator by email',
  inputSchema: z.object({ token: z.string().optional(), email: z.string().optional(), removeId: z.string().optional() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const { records } = await db.admins.findAll({ limit: 500 });
    if (input.removeId) {
      const target = records.find((r) => r.id === input.removeId);
      if (!target) throw badRequest('Administrator not found.');
      if (records.length <= 1) throw badRequest('At least one administrator is required.');
      if ((target.email ?? '').toLowerCase() === actor.email.toLowerCase()) throw badRequest('You cannot remove yourself.');
      await db.admins.delete({ id: target.id });
      return { success: true };
    }
    const email = (input.email ?? '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw badRequest('Enter a valid email.');
    if (records.some((r) => (r.email ?? '').toLowerCase() === email)) throw badRequest('Already an administrator.');
    await db.admins.create({ record: { email, role: 'Administrator' } });
    return { success: true };
  },
});
