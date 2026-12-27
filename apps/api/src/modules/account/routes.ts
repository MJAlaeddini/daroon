import type { FastifyInstance } from 'fastify';
import { AddEmailBody, ProfileBody } from '@daroon/shared';
import { parse } from '../../lib/validate';
import type { Deps } from '../../app';
import { accountOf, accountService } from './service';
import { authService } from '../auth/service';

export default async function accountRoutes(app: FastifyInstance, { deps }: { deps: Deps }) {
  const svc = accountService(deps);
  app.addHook('preHandler', app.requireUser);

  app.get('/me', async (req) => ({ account: await accountOf(deps, req.user!.id) }));

  app.patch('/me', async (req) => {
    const { name } = parse(ProfileBody, req.body);
    return { account: await svc.rename(req.user!.id, name) };
  });

  /* the code for a new address is asked for at /auth/email/request, like any other */
  const strict = { config: { rateLimit: { max: deps.config.AUTH_RATE_LIMIT, timeWindow: '15 minutes' } } };
  app.put('/me/email', strict, async (req) => {
    const { email, code } = parse(AddEmailBody, req.body);
    await authService(deps).addEmail(req.user!.id, email, code);
    return { account: await accountOf(deps, req.user!.id) };
  });

  app.get('/me/export', async (req, reply) => {
    reply.header('content-disposition', 'attachment; filename="daroon-export.json"');
    return svc.exportAll(req.user!.id);
  });

  app.delete('/me', async (req, reply) => {
    await svc.remove(req.user!.id);
    await app.endSession(reply, req);
    return reply.code(204).send();
  });
}
