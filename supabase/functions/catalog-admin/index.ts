// ==============================================================================
// Supabase Edge Function: catalog-admin
//
// Escrituras del panel de administrador. RLS bloquea al rol anónimo, así que
// esta función:
//   1. Verifica el token HMAC emitido por `admin-auth`.
//   2. Escribe con la service role key (omite RLS).
//
// Secrets necesarios (ADMIN_TOKEN_SECRET ya lo usa admin-auth):
//   supabase secrets set ADMIN_TOKEN_SECRET="cadena-aleatoria-larga"
//
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase automáticamente.
//
// Despliegue:
//   supabase functions deploy catalog-admin --no-verify-jwt --use-api
//
// `--no-verify-jwt` es intencional: la autorización real es el token HMAC.
// ==============================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

function fromBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return atob(padded);
}

function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Convierte un nombre de nota en un slug estable (sin acentos). */
function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'nota';
}

/** Verifica la firma HMAC del token y su caducidad. */
async function verifyToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [body, signature] = parts;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );

  let expected: Uint8Array;
  try {
    const binary = fromBase64Url(signature);
    expected = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  } catch {
    return false;
  }

  const valid = await crypto.subtle.verify('HMAC', key, expected, encoder.encode(body));
  if (!valid) return false;

  try {
    const payload = JSON.parse(fromBase64Url(body)) as { role?: string; exp?: number };
    if (payload.role !== 'admin') return false;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

// Columnas que el panel puede modificar. Lista blanca: evita que se escriba
// cualquier campo arbitrario desde el navegador.
const ALLOWED_FIELDS = new Set([
  'name',
  'code',
  'brand',
  'gender',
  'family',
  'subfamily',
  'main_category',
  'image_url',
  'top_notes',
  'heart_notes',
  'base_notes',
  'all_notes',
  'description',
  'intensity',
  'sweetness',
  'occasion',
  'personality',
  'age_range',
  'skin_compat',
  'sensation',
  'environment',
  'main_accords',
  'appearance',
  'is_customized'
]);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const tokenSecret = Deno.env.get('ADMIN_TOKEN_SECRET') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!tokenSecret || !supabaseUrl || !serviceKey) {
    return json({ error: 'server_not_configured' }, 500);
  }

  // El token viaja en el header Authorization: Bearer <token>.
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token || !(await verifyToken(token, tokenSecret))) {
    return json({ error: 'unauthorized' }, 401);
  }

  let body: {
    action?: string;
    code?: string;
    updates?: Record<string, unknown>;
    noteName?: string;
    newCategory?: string;
    toNote?: string;
    description?: string;
    photoUrl?: string;
    displayName?: string;
    botanicalName?: string;
    familyId?: string;
    notes?: Array<{ name?: string; category?: string }>;
    config?: unknown;
    settings?: Record<string, unknown>;
    product?: Record<string, unknown>;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const action = typeof body?.action === 'string' ? body.action : 'update';

  // ---------------------------------------------------------------------------
  // Configuración del Test Inteligente (tabla `quiz_config`).
  // ---------------------------------------------------------------------------
  if (action === 'quiz_config_save') {
    const quizConfig = body?.config;
    if (!quizConfig || typeof quizConfig !== 'object' || Array.isArray(quizConfig)) {
      return json({ error: 'invalid_config' }, 400);
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/quiz_config?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify({
        id: 'default',
        config: quizConfig,
        updated_at: new Date().toISOString()
      })
    });

    const text = await res.text();
    if (!res.ok) {
      return json(
        { error: 'database_error', status: res.status, detail: text.slice(0, 400) },
        502
      );
    }
    return json({ ok: true, action: 'quiz_config_save' });
  }

  // ---------------------------------------------------------------------------
  // Configuración global (tabla `app_settings`): moneda, IVA, tasa BCV e
  // imágenes del armador. Lectura pública, escritura solo administrador.
  // ---------------------------------------------------------------------------
  if (action === 'settings_save') {
    const settings = body?.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return json({ error: 'invalid_settings' }, 400);
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/app_settings?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify({
        id: 'default',
        value: settings,
        updated_at: new Date().toISOString()
      })
    });

    const text = await res.text();
    if (!res.ok) {
      return json(
        { error: 'database_error', status: res.status, detail: text.slice(0, 400) },
        502
      );
    }
    return json({ ok: true, action: 'settings_save' });
  }

  // ---------------------------------------------------------------------------
  // Acciones sobre la tabla `notes` (categorías, notas nuevas, borrar/merge).
  // ---------------------------------------------------------------------------
  if (action.startsWith('note_') || action === 'notes_ensure') {
    const noteName = typeof body?.noteName === 'string' ? body.noteName.trim() : '';
    if (!noteName && action !== 'notes_ensure') return json({ error: 'missing_note_name' }, 400);

    const notesUrl = `${supabaseUrl}/rest/v1/notes`;
    const authHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json'
    };

    const normalizeNoteKey = (value: string) =>
      String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const findNote = async (name: string) => {
      const select =
        'id,name,slug,category,description,photo_url,display_name,botanical_name,is_customized';
      const res = await fetch(
        `${notesUrl}?name=eq.${encodeURIComponent(name)}&select=${select}`,
        { headers: authHeaders }
      );
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows) && rows.length > 0) return rows[0];
      }

      // Si no coincide exactamente, busca la misma nota ignorando mayúsculas,
      // tildes y puntuación ("ambar" = "Ámbar", "Pino." = "Pino").
      const key = normalizeNoteKey(name);
      if (!key) return null;
      const allRes = await fetch(`${notesUrl}?select=${select}`, { headers: authHeaders });
      if (!allRes.ok) return null;
      const allRows = await allRes.json().catch(() => []);
      if (!Array.isArray(allRows)) return null;
      return allRows.find((row: { name?: string }) => normalizeNoteKey(row?.name || '') === key) || null;
    };

    if (action === 'note_category' || action === 'note_upsert') {
      const category = typeof body?.newCategory === 'string' && body.newCategory.trim()
        ? body.newCategory.trim()
        : 'Aromática';
      const description = typeof body?.description === 'string' ? body.description : undefined;
      const photoUrl = typeof body?.photoUrl === 'string' ? body.photoUrl.trim() : undefined;
      const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : undefined;
      const botanicalName = typeof body?.botanicalName === 'string' ? body.botanicalName.trim() : undefined;
      const now = new Date().toISOString();

      const existing = await findNote(noteName);
      if (existing) {
        const patch: Record<string, unknown> = { category, updated_at: now };
        if (description !== undefined) patch.description = description;
        // Nunca se borra una foto o un nombre ya guardado por enviar un campo vacío.
        // Para limpiar la ficha se usa `note_reset`.
        if (photoUrl) patch.photo_url = photoUrl;
        if (displayName) patch.display_name = displayName;
        if (botanicalName) patch.botanical_name = botanicalName;
        if (action === 'note_upsert') patch.is_customized = true;
        const res = await fetch(`${notesUrl}?id=eq.${existing.id}`, {
          method: 'PATCH',
          headers: { ...authHeaders, Prefer: 'return=representation' },
          body: JSON.stringify(patch)
        });
        if (!res.ok) {
          return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
        }
        return json({ ok: true, action, noteName, updated: true });
      }

      const res = await fetch(notesUrl, {
        method: 'POST',
        headers: { ...authHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          name: noteName,
          slug: slugify(noteName),
          category,
          description: description ?? `Nota olfativa: ${noteName}`,
          photo_url: photoUrl || null,
          display_name: displayName || noteName,
          botanical_name: botanicalName || null,
          is_customized: action === 'note_upsert',
          updated_at: now
        })
      });
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, noteName, created: true });
    }

    if (action === 'note_reset') {
      const existing = await findNote(noteName);
      if (!existing) return json({ ok: true, action, noteName, reset: false });

      const res = await fetch(`${notesUrl}?id=eq.${existing.id}`, {
        method: 'PATCH',
        headers: { ...authHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          photo_url: null,
          display_name: null,
          botanical_name: null,
          is_customized: false,
          updated_at: new Date().toISOString()
        })
      });
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, noteName, reset: true });
    }

    if (action === 'note_delete') {
      const existing = await findNote(noteName);
      if (!existing) return json({ ok: true, action, noteName, deleted: false });
      const res = await fetch(`${notesUrl}?id=eq.${existing.id}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, noteName, deleted: true });
    }

    if (action === 'note_merge') {
      const target = typeof body?.toNote === 'string' ? body.toNote.trim() : '';
      if (!target) return json({ error: 'missing_target_note' }, 400);

      const sourceRow = await findNote(noteName);
      const targetRow = await findNote(target);

      if (!sourceRow) {
        // La nota de origen no existía: solo aseguramos la nota destino.
        if (!targetRow) {
          await fetch(notesUrl, {
            method: 'POST',
            headers: { ...authHeaders, Prefer: 'resolution=merge-duplicates' },
            body: JSON.stringify({
              name: target,
              slug: slugify(target),
              category: 'Aromática',
              description: `Nota olfativa: ${target}`
            })
          });
        }
        return json({ ok: true, action, noteName, toNote: target, merged: false });
      }

      if (targetRow) {
        // Ambas existen: las relaciones del perfume pasan a la nota destino y
        // después se elimina la fila duplicada.
        const linksUrl = `${supabaseUrl}/rest/v1/fragrance_notes`;
        const linkRes = await fetch(
          `${linksUrl}?note_id=eq.${sourceRow.id}&select=id,fragrance_id,note_id`,
          { headers: authHeaders }
        );
        const links = linkRes.ok ? await linkRes.json().catch(() => []) : [];
        for (const link of Array.isArray(links) ? links : []) {
          const dupRes = await fetch(
            `${linksUrl}?fragrance_id=eq.${encodeURIComponent(link.fragrance_id)}&note_id=eq.${targetRow.id}&select=id`,
            { headers: authHeaders }
          );
          const dups = dupRes.ok ? await dupRes.json().catch(() => []) : [];
          if (Array.isArray(dups) && dups.length > 0) {
            await fetch(`${linksUrl}?id=eq.${link.id}`, { method: 'DELETE', headers: authHeaders });
          } else {
            await fetch(`${linksUrl}?id=eq.${link.id}`, {
              method: 'PATCH',
              headers: authHeaders,
              body: JSON.stringify({ note_id: targetRow.id })
            });
          }
        }
        await fetch(`${notesUrl}?id=eq.${sourceRow.id}`, { method: 'DELETE', headers: authHeaders });
      } else {
        // Solo existe el origen: se renombra al destino canónico.
        await fetch(`${notesUrl}?id=eq.${sourceRow.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ name: target, slug: slugify(target) })
        });
      }
      return json({ ok: true, action, noteName, toNote: target, merged: true });
    }

    if (action === 'notes_ensure') {
      const incoming = Array.isArray(body?.notes) ? body.notes : [];
      const seenIncoming = new Set<string>();
      const normalized = incoming
        .filter((item) => item && typeof item.name === 'string' && item.name.trim())
        .filter((item) => {
          const key = normalizeNoteKey(item.name);
          if (!key || seenIncoming.has(key)) return false;
          seenIncoming.add(key);
          return true;
        })
        .map((item) => {
          const name = item.name!.trim();
          const category =
            typeof item.category === 'string' && item.category.trim()
              ? item.category.trim()
              : 'Aromática';
          return {
            name,
            slug: slugify(name),
            category,
            description: `Nota olfativa: ${name}`
          };
        });

      if (normalized.length === 0) return json({ ok: true, action, inserted: 0 });

      // Solo se insertan las que aún no existen: nunca se sobrescribe una
      // categoría o descripción ya curada por el administrador. La comparación
      // ignora mayúsculas, tildes y puntuación para no crear duplicados.
      const existingRes = await fetch(`${notesUrl}?select=name`, { headers: authHeaders });
      const existingRows = existingRes.ok ? await existingRes.json().catch(() => []) : [];
      const existing = new Set(
        (Array.isArray(existingRows) ? existingRows : []).map((row: { name?: string }) =>
          normalizeNoteKey(row.name || '')
        )
      );

      const missing = normalized.filter((item) => !existing.has(normalizeNoteKey(item.name)));
      if (missing.length === 0) return json({ ok: true, action, inserted: 0 });

      const res = await fetch(notesUrl, {
        method: 'POST',
        headers: { ...authHeaders, Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(missing)
      });
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, inserted: missing.length });
    }

    return json({ error: 'unknown_note_action', action }, 400);
  }

  // ---------------------------------------------------------------------------
  // Fotos de las familias olfativas (tabla `family_photos`).
  // ---------------------------------------------------------------------------
  if (action === 'family_photo_save' || action === 'family_photo_reset') {
    const familyId = typeof body?.familyId === 'string' ? body.familyId.trim() : '';
    if (!familyId) return json({ error: 'missing_family_id' }, 400);

    const familyUrl = `${supabaseUrl}/rest/v1/family_photos`;
    const familyHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json'
    };

    if (action === 'family_photo_reset') {
      const res = await fetch(
        `${familyUrl}?family_id=eq.${encodeURIComponent(familyId)}`,
        { method: 'DELETE', headers: familyHeaders }
      );
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, familyId });
    }

    const photoUrl = typeof body?.photoUrl === 'string' ? body.photoUrl.trim() : '';
    if (!photoUrl) return json({ error: 'missing_photo_url' }, 400);

    const res = await fetch(`${familyUrl}?on_conflict=family_id`, {
      method: 'POST',
      headers: {
        ...familyHeaders,
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify({
        family_id: familyId,
        photo_url: photoUrl,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
    }
    return json({ ok: true, action, familyId });
  }

  // ---------------------------------------------------------------------------
  // Catálogo de hogar y líneas especiales (difusores, esencias, ambientadores,
  // textiles, mascotas y barbería).
  // ---------------------------------------------------------------------------
  if (action === 'home_care_save' || action === 'home_care_delete') {
    const raw = (body as { product?: Record<string, unknown> }).product;
    const productId = typeof raw?.id === 'string' ? raw.id : '';

    if (action === 'home_care_delete') {
      if (!productId) return json({ error: 'missing_product_id' }, 400);
      const res = await fetch(
        `${supabaseUrl}/rest/v1/home_care_products?id=eq.${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
      if (!res.ok) {
        return json({ error: 'database_error', detail: (await res.text()).slice(0, 400) }, 502);
      }
      return json({ ok: true, action, id: productId });
    }

    const allowedLines = new Set(['diffuser', 'essence', 'ambient', 'textile', 'pet', 'barber']);
    const line = typeof raw?.line === 'string' ? raw.line : '';
    const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
    if (!allowedLines.has(line)) return json({ error: 'invalid_line' }, 400);
    if (!name) return json({ error: 'missing_name' }, 400);

    const notesValue = raw?.notes;
    const notes = Array.isArray(notesValue)
      ? notesValue.map((note) => String(note).trim()).filter(Boolean)
      : [];

    const payload: Record<string, unknown> = {
      line,
      name,
      family: typeof raw?.family === 'string' ? raw.family.trim() : null,
      notes,
      description: typeof raw?.description === 'string' ? raw.description.trim() : null,
      image_url: typeof raw?.image === 'string' ? raw.image.trim() : null,
      price:
        typeof raw?.price === 'number' && Number.isFinite(raw.price)
          ? raw.price
          : typeof raw?.price === 'string' && raw.price.trim() !== ''
          ? Number(raw.price)
          : null,
      capacity: typeof raw?.capacity === 'string' ? raw.capacity.trim() : null,
      is_customized: true
    };

    const isUpdate = Boolean(productId);
    const res = await fetch(
      isUpdate
        ? `${supabaseUrl}/rest/v1/home_care_products?id=eq.${encodeURIComponent(productId)}`
        : `${supabaseUrl}/rest/v1/home_care_products`,
      {
        method: isUpdate ? 'PATCH' : 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify(payload)
      }
    );

    const text = await res.text();
    if (!res.ok) {
      return json({ error: 'database_error', status: res.status, detail: text.slice(0, 400) }, 502);
    }

    return json({ ok: true, action, product: payload });
  }

  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const updates = body?.updates;

  if (!code) return json({ error: 'missing_code' }, 400);

  // Restablecer: deja de aplicar la fila como override compartido. Los valores
  // originales siguen viviendo en el catálogo local del navegador.
  if (action === 'reset') {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/fragrances?code=eq.${encodeURIComponent(code)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({ is_customized: false, updated_at: new Date().toISOString() })
      }
    );
    const text = await res.text();
    if (!res.ok) {
      return json({ error: 'database_error', status: res.status, detail: text.slice(0, 400) }, 502);
    }
    return json({ ok: true, action: 'reset', code });
  }

  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    return json({ error: 'missing_updates' }, 400);
  }

  const payload: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(updates)) {
    if (!ALLOWED_FIELDS.has(field)) continue;
    payload[field] = value;
  }

  if (Object.keys(payload).length === 0) {
    return json({ error: 'no_allowed_fields' }, 400);
  }

  // Cualquier fila tocada por el panel queda marcada como personalizada.
  // Así el catálogo público sabe que debe leerla como override remoto.
  payload.is_customized = true;

  if (action === 'insert') {
    if (typeof payload.code === 'string') payload.code = payload.code.trim().toUpperCase();
    for (const required of ['name', 'brand', 'gender', 'family', 'main_category', 'intensity']) {
      if (!payload[required]) return json({ error: 'missing_field', field: required }, 400);
    }

    // Un código solo puede existir una vez: nunca se crea una ficha duplicada.
    const insertCode = String(payload.code || code).trim().toUpperCase();
    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/fragrances?code=eq.${encodeURIComponent(insertCode)}&select=code,name,brand`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    const dupRows = dupRes.ok ? await dupRes.json().catch(() => []) : [];
    if (Array.isArray(dupRows) && dupRows.length > 0) {
      return json(
        {
          error: 'duplicate_code',
          code: insertCode,
          existing: { name: dupRows[0].name, brand: dupRows[0].brand }
        },
        409
      );
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/fragrances`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    });

    const text = await res.text();
    if (!res.ok) {
      const duplicate = res.status === 409 || /duplicate key|unique constraint/i.test(text);
      return json(
        {
          error: duplicate ? 'duplicate_code' : 'database_error',
          code: insertCode,
          status: res.status,
          detail: text.slice(0, 400)
        },
        duplicate ? 409 : 502
      );
    }

    return json({ ok: true, action, code, fields: Object.keys(payload) });
  }

  payload.updated_at = new Date().toISOString();

  // Al cambiar el código de una ficha tampoco se permite repetir uno existente.
  if (typeof payload.code === 'string') {
    payload.code = payload.code.trim().toUpperCase();
    if (payload.code !== code.trim().toUpperCase()) {
      const dupRes = await fetch(
        `${supabaseUrl}/rest/v1/fragrances?code=eq.${encodeURIComponent(String(payload.code))}&select=code,name,brand`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const dupRows = dupRes.ok ? await dupRes.json().catch(() => []) : [];
      if (Array.isArray(dupRows) && dupRows.length > 0) {
        return json(
          {
            error: 'duplicate_code',
            code: payload.code,
            existing: { name: dupRows[0].name, brand: dupRows[0].brand }
          },
          409
        );
      }
    }
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/fragrances?code=eq.${encodeURIComponent(code)}`,
    {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    }
  );

  const text = await res.text();
  if (!res.ok) {
    const duplicate = res.status === 409 || /duplicate key|unique constraint/i.test(text);
    return json(
      {
        error: duplicate ? 'duplicate_code' : 'database_error',
        code: payload.code || code,
        status: res.status,
        detail: text.slice(0, 400)
      },
      duplicate ? 409 : 502
    );
  }

  let rows: unknown[] = [];
  try {
    rows = JSON.parse(text);
  } catch {
    rows = [];
  }

  if (action === 'replace' && (!Array.isArray(rows) || rows.length === 0)) {
    // No existía la fila: se crea con el código indicado.
    const createPayload = { ...payload, code: payload.code || code };
    const createRes = await fetch(`${supabaseUrl}/rest/v1/fragrances`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(createPayload)
    });
    if (!createRes.ok) {
      return json({ error: 'database_error', detail: (await createRes.text()).slice(0, 400) }, 502);
    }
    return json({ ok: true, action: 'replace', code, created: true, fields: Object.keys(payload) });
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return json({ error: 'not_found', code }, 404);
  }

  return json({ ok: true, code, fields: Object.keys(payload) });
});
