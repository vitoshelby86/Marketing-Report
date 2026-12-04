import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, authEnabled, verifySession } from '@/lib/auth';
import { redis } from '@/lib/store';
import { USERS_KEY, getUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ enabled: false, user: null, needsSetup: false });
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const stored = s ? await getUser(s.u) : null;
  const needsSetup = !s && Number(await redis('HLEN', USERS_KEY)) === 0;
  return NextResponse.json({
    enabled: true,
    needsSetup,
    user: stored && !stored.locked ? { username: stored.username, name: stored.name, role: stored.role, channels: stored.channels, mustChange: stored.mustChange } : null,
  });
}
