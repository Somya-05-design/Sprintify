import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { changeBus } from '@/lib/events';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const responseStream = new TransformStream();
  const writer = responseStream.writable.getWriter();
  const encoder = new TextEncoder();

  // Write notification packet when changeBus triggers
  const onChange = () => {
    try {
      writer.write(encoder.encode('data: change\n\n'));
    } catch (e) {
      console.error('Error writing SSE stream:', e);
    }
  };

  changeBus.on('change', onChange);

  // Keep-alive heartbeat interval to prevent gateway timeouts
  const heartbeatInterval = setInterval(() => {
    try {
      writer.write(encoder.encode('data: ping\n\n'));
    } catch {
      // Stream likely aborted already
    }
  }, 15000);

  // Detect connection abort and cleanup
  req.signal.addEventListener('abort', () => {
    clearInterval(heartbeatInterval);
    changeBus.off('change', onChange);
    try {
      writer.close();
    } catch {
      // Already closed
    }
  });

  return new Response(responseStream.readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable buffering for Nginx/Vercel proxies
    },
  });
}
