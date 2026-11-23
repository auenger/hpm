const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
});
const readTotal = 'SELECT total FROM firework_total WHERE id = 1';
const readGroups = 'SELECT house,country,province,total FROM firework_groups';

export async function onRequestGet({ env, request }) {
  try {
    if (new URL(request.url).searchParams.has('groups')) {
      const groups = await env.FIREWORKS.prepare(readGroups).all();
      return reply({groups:groups.results});
    }
    const [count, groups] = await env.FIREWORKS.batch([
      env.FIREWORKS.prepare(readTotal),
      env.FIREWORKS.prepare(readGroups)
    ]);
    return reply({ total:count.results[0].total, groups:groups.results, scope:'global' });
  } catch {
    return reply({ error: '计数暂时不可用' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply({}, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  const { eventId, house, shareRegion } = await request.json().catch(() => null) || {};
  if (typeof eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) return reply({}, 400);
  try {
    const dorm = ['gelanfenduo','heqipaqi','lawenkelao','silaitelin'].includes(house) ? house : '';
    const cf = shareRegion === false ? null : request.cf;
    const country = /^[A-Z]{2}$/.test(cf?.country || '') && cf.country !== 'XX' ? cf.country : '';
    const region = (cf?.regionCode || '').replace(/^CN-/, '');
    const province = country === 'CN' && /^[A-Z0-9]{1,3}$/.test(region) ? region : '';
    const [, result, groups] = await env.FIREWORKS.batch([
      env.FIREWORKS.prepare('INSERT OR IGNORE INTO firework_places (event_id,house,country,province) VALUES (?,?,?,?)').bind(eventId.toLowerCase(),dorm,country,province),
      env.FIREWORKS.prepare(readTotal),
      env.FIREWORKS.prepare(readGroups)
    ]);
    return reply({ total:result.results[0].total, groups:groups.results, scope:'global' });
  } catch {
    return reply({ error: '计数暂时不可用' }, 503);
  }
}
