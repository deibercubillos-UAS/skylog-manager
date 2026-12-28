// Skylog V2.0 — SMS. "Matriz de peligros" se fusionó con "Tarjeta de riesgo"
// en la pantalla unificada "Gestión del riesgo" (/sms/riesgos). Esta ruta se
// mantiene como redirección para no romper enlaces antiguos (Cambios, etc.).
import { redirect } from 'next/navigation';

export default function MatrizPeligrosRedirect() {
  redirect('/sms/riesgos');
}
