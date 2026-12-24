import { ModulePermissionsMap, UserRole } from '@/types/models';

const SUPER_ADMIN_EMAILS = ['stefga1@gmail.com', 'elipic1@hotmail.com'];

/**
 * Vérifie si l'adresse e-mail correspond à un Super-Administrateur de SBC (Secrétaire ou Président).
 */
export function isSuperAdmin(email: string | undefined | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Valide si un membre possède une permission granulaire spécifique pour un module.
 * 
 * @param role Le rôle actuel du membre ('visitor' | 'member' | 'daily_member' | 'admin')
 * @param permissions L'objet de permissions JSONB stocké en base de données
 * @param moduleId L'identifiant du module (ex: 'config')
 * @param actionId L'identifiant de l'action (ex: 'edit')
 * @param email L'adresse e-mail (pour le bypass Super-Admin)
 */
export function hasPermission(
  role: UserRole | string | undefined | null,
  permissions: ModulePermissionsMap | null | undefined,
  moduleId: string,
  actionId: string,
  _email?: string | null
): boolean {
  // Aligné strictement sur le rôle DB 'admin' (aucun bypass par e-mail)
  if (role !== 'admin') {
    return false;
  }

  // Fail-closed : sans permissions explicites pour le module, accès refusé
  if (!permissions || Object.keys(permissions).length === 0) {
    return false;
  }

  const modulePermissions = permissions[moduleId];
  if (modulePermissions === undefined || modulePermissions === null) {
    return false;
  }

  // Supporte à la fois les structures JSONB sous forme de tableaux: { config: ['view', 'edit'] }
  if (Array.isArray(modulePermissions)) {
    return modulePermissions.includes(actionId);
  }

  // Et sous forme de records: { config: { view: true, edit: true } }
  if (typeof modulePermissions === 'object' && modulePermissions !== null) {
    return Boolean((modulePermissions as Record<string, boolean>)[actionId]);
  }

  return false;
}
