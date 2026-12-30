import { createClient } from 'npm:@supabase/supabase-js@2';

// 90일 동안 쓰지 않은 게스트 계정과 올린 파일을 지운다. DB의 cron이 하루 한 번 부른다(step43).
// 요청에 담긴 비밀값이 DB의 Vault에 있는 값과 같을 때만 동작한다. 확인은 DB(expired_guest_ids)가 한다.
// 누구를 지울지도 DB만 정하고, 요청 내용은 읽지 않으며, 아무 정보도 돌려주지 않는다.

async function listPaths(client: ReturnType<typeof createClient>, bucket: string, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  const queue = [prefix];
  while (queue.length) {
    const folder = queue.shift()!;
    let offset = 0;
    for (;;) {
      const { data, error } = await client.storage.from(bucket).list(folder, { limit: 100, offset });
      if (error) throw error;
      for (const item of data ?? []) {
        const path = folder + '/' + item.name;
        if (item.id) paths.push(path);
        else queue.push(path);
      }
      if (!data || data.length < 100) break;
      offset += data.length;
    }
  }
  return paths;
}

const reply = (status: number, ok: boolean) => new Response(JSON.stringify({ ok }), { status, headers: { 'Content-Type': 'application/json' } });

export default { async fetch(request: Request) {
  if (request.method !== 'POST') return reply(405, false);
  const token = request.headers.get('x-cleanup-token');
  if (!token) return reply(401, false);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return reply(500, false);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await admin.rpc('expired_guest_ids', { p_token: token, p_limit: 50 });
  if (error?.code === '42501') return reply(401, false);
  if (error) { console.error('cleanup-guests list failed', error.message); return reply(500, false); }

  let deleted = 0, failed = 0;
  for (const id of (data ?? []) as string[]) {
    try {
      for (const bucket of ['lab-private', 'lab-public']) {
        const paths = await listPaths(admin, bucket, id);
        for (let i = 0; i < paths.length; i += 100) {
          const { error: removeError } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
          if (removeError) throw removeError;
        }
      }
      // 파일을 다 지운 뒤에만 계정을 지운다. 실패하면 다음 날 다시 시도한다.
      const { error: deleteError } = await admin.auth.admin.deleteUser(id);
      if (deleteError) throw deleteError;
      deleted++;
    } catch (cause) {
      failed++;
      console.error('cleanup-guests failed', cause instanceof Error ? cause.message : 'unknown');
    }
  }
  console.log(`cleanup-guests deleted=${deleted} failed=${failed}`);
  return reply(failed ? 500 : 200, !failed);
} };
