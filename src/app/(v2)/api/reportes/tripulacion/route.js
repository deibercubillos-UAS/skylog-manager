// Skylog V2.0 — Formatos: Expediente de Tripulación. Dos usos:
//  · general (sin `personId`): una fila por persona activa de la organización, para la cuadrícula de verificación;
//  · individual (`personId`): el expediente completo de un tripulante, con foto (la pantalla pide uno por uno para que cada
//    respuesta quepa en el tope de 4,5 MB de Vercel).
// Por persona: identificación, CIPU, contacto, contacto de emergencia, certificado médico, adiciones de la licencia,
// documentos cargados al expediente, horas de vuelo (total y por línea de vista) y exámenes. Con `list=1` devuelve solo
// las personas para elegir. Todo sale de lo registrado (nada se inventa); los vuelos anulados no cuentan. Solo gestores.
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanView } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { fetchAllPages } from '@skylog/domain';
import { storageSignedUrl } from '@/lib/storage';

const LOS = ['VLOS', 'EVLOS', 'BVLOS'];
const PHOTO_BUCKET = 'documents';
const PHOTO_MAX_BYTES = 4 * 1024 * 1024;

// La foto va incrustada en el PDF: se baja desde el almacenamiento privado (URL firmada de corta vida) y se entrega como
// data URL. Si falla o no hay foto, el expediente sale con el recuadro vacío.
async function loadPhoto(avatarPath) {
  if (!avatarPath) return null;
  try {
    const { data, error } = await storageSignedUrl({ bucket: PHOTO_BUCKET, key: avatarPath, expiresIn: 120 });
    if (error || !data?.signedUrl) return null;
    const res = await fetch(data.signedUrl);
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').split(';')[0];
    const format = { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WEBP' }[type];
    if (!format) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > PHOTO_MAX_BYTES) return null;
    return { dataUrl: `data:${type};base64,${buf.toString('base64')}`, format };
  } catch {
    return null;
  }
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const personId = searchParams.get('personId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanView(memberships, organizationId, 'AC2')) return Response.json({ error: 'Solo un gestor puede ver los formatos de tripulación' }, { status: 403 });

  const { data, error } = await supabase
    .from('memberships')
    .select('person:person_id(id, full_name, document_type, document_number, phone, email, license_number, medical_cert_expiry, avatar_path, emergency_contact_name, emergency_contact_phone)')
    .eq('organization_id', organizationId)
    .eq('status', 'activa');
  if (error) return dbError(error, 'reportes/tripulacion');

  // Una persona aparece una sola vez aunque tenga más de una membresía activa en la organización.
  const seen = new Set();
  let people = [];
  for (const m of data || []) {
    if (!m.person || seen.has(m.person.id)) continue;
    seen.add(m.person.id);
    people.push(m.person);
  }
  people.sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'es'));

  if (searchParams.get('list') === '1') return Response.json({ people: people.map((p) => ({ id: p.id, fullName: p.full_name })) });

  if (personId) {
    people = people.filter((p) => p.id === personId);
    if (!people.length) return Response.json({ error: 'Esa persona no es miembro activo de la organización' }, { status: 404 });
  }
  const ids = people.map((p) => p.id);

  const flights = ids.length
    ? await fetchAllPages((a, b) => supabase.from('flights').select('pilot_person_id, takeoff_at, total_time, visual_condition').eq('organization_id', organizationId).in('pilot_person_id', ids).order('takeoff_at').order('id').range(a, b))
    : { rows: [], error: null, truncated: false };
  if (flights.error) return dbError(flights.error, 'reportes/tripulacion vuelos');

  const [additions, documents, attempts] = ids.length
    ? await Promise.all([
        supabase.from('person_additions').select('person_id, addition, valid_until').in('person_id', ids).order('addition'),
        supabase.from('person_documents').select('person_id, doc_type, created_at').in('person_id', ids),
        supabase.from('training_exam_attempts').select('person_id, type, score, passed, created_at').eq('organization_id', organizationId).in('person_id', ids).order('created_at', { ascending: false }).limit(2000),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  for (const [r, ctx] of [[additions, 'adiciones'], [documents, 'documentos'], [attempts, 'examenes']]) if (r.error) return dbError(r.error, `reportes/tripulacion ${ctx}`);

  const hoursBy = new Map();
  for (const f of flights.rows) {
    const h = hoursBy.get(f.pilot_person_id) || { flights: 0, hours: 0, VLOS: 0, EVLOS: 0, BVLOS: 0, other: 0, last: null };
    const t = Number(f.total_time) || 0;
    h.flights += 1;
    h.hours += t;
    const los = String(f.visual_condition || '').trim().toUpperCase();
    h[LOS.includes(los) ? los : 'other'] += t;
    if (!h.last || f.takeoff_at > h.last) h.last = f.takeoff_at;
    hoursBy.set(f.pilot_person_id, h);
  }
  const group = (rows, pick) => {
    const m = new Map();
    for (const r of rows || []) {
      if (!m.has(r.person_id)) m.set(r.person_id, []);
      m.get(r.person_id).push(pick(r));
    }
    return m;
  };
  const addsBy = group(additions.data, (r) => ({ addition: r.addition, validUntil: r.valid_until }));
  const docsBy = group(documents.data, (r) => ({ type: r.doc_type, uploadedAt: r.created_at }));
  // Exámenes: el intento más reciente de cada pista (la lista ya viene del más nuevo al más antiguo).
  const examsBy = new Map();
  for (const a of attempts.data || []) {
    const cur = examsBy.get(a.person_id) || new Map();
    if (!cur.has(a.type)) cur.set(a.type, { type: a.type, score: a.score, passed: a.passed, at: a.created_at });
    examsBy.set(a.person_id, cur);
  }

  const withPhoto = !!personId;
  const members = [];
  for (const p of people) {
    members.push({
      id: p.id,
      fullName: p.full_name,
      documentType: p.document_type,
      documentNumber: p.document_number,
      phone: p.phone,
      email: p.email,
      cipu: p.license_number,
      medicalExpiry: p.medical_cert_expiry,
      emergencyName: p.emergency_contact_name,
      emergencyPhone: p.emergency_contact_phone,
      additions: addsBy.get(p.id) || [],
      documents: docsBy.get(p.id) || [],
      exams: [...(examsBy.get(p.id)?.values() || [])],
      hours: hoursBy.get(p.id) || { flights: 0, hours: 0, VLOS: 0, EVLOS: 0, BVLOS: 0, other: 0, last: null },
      photo: withPhoto ? await loadPhoto(p.avatar_path) : null,
    });
  }
  const { data: org } = await supabase.from('organizations').select('nit').eq('id', organizationId).maybeSingle();
  return Response.json({ members, org: { nit: org?.nit || null }, truncated: flights.truncated });
}
