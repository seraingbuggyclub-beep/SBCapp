import { redirect } from 'next/navigation';

/**
 * Le libre-service buvette est désactivé : seuls les référents autorisés
 * encaissent via /buvette sur leur caisse assignée.
 */
export default function BuvetteSelfServicePage() {
  redirect('/dashboard');
}
