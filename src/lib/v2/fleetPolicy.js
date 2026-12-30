// Skylog V2.0 — ¿esta organización puede cargar vuelos de equipos que no están en su flota? Es una marca por organización
// (`organizations.allow_flights_outside_fleet`, migración 20261230120000); por defecto no. Si la columna aún no existe en la
// base (migración sin aplicar) responde que no: el cruce por serial sigue protegiendo.
export async function orgAllowsOutsideFleet(admin, organizationId) {
  if (!organizationId) return false;
  const { data, error } = await admin.from('organizations').select('allow_flights_outside_fleet').eq('id', organizationId).maybeSingle();
  if (error) return false;
  return !!data?.allow_flights_outside_fleet;
}
