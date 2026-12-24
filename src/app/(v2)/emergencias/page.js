'use client';

import { useEffect, useState } from 'react';
import { SectionHero } from '../_components/SectionHero';
import EmergencyContacts from '../organizacion/_EmergencyContacts';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';
import { generateEmergencyDirectoryPdf } from '@/lib/v2/reportGenerators';

// Números de emergencia de la organización, a la vista de todos los miembros (en campo, desde el celular).
export default function EmergenciasPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDutyContext()
      .then((r) => r.json())
      .then((d) => {
        setContext(d);
        setOrganizationId(pickOrganizationId(d));
      })
      .catch((e) => setError(e.message));
  }, []);

  const org = context?.organizations?.find((o) => o.id === organizationId);

  async function download(contacts) {
    try {
      await generateEmergencyDirectoryPdf({ contacts, org: { nit: org?.nit || null } }, { orgName: org?.name, logoUrl: org?.logoUrl, format: { code: '', version: '1.0' } });
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHero eyebrow="Operación" title="Emergencias" description="Números a los que llamar en caso de accidente, incidente o emergencia. Los ve todo el equipo; un gestor los carga y los edita." />
      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
      {organizationId && <EmergencyContacts organizationId={organizationId} onDownload={download} />}
    </div>
  );
}
