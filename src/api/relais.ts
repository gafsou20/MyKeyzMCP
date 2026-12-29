import { http } from '../core/client.js';
import type { DataTable } from '../types/api.js';

/**
 * Relais : confier une demande à un collègue. Routes `/relais/*` de l'API
 * (`RelaisController.php`, fichiers neufs). Droits, périmètre, envoi unique et
 * WhatsApp sont gérés par l'API ; ce serveur n'ajoute que le vocabulaire.
 */
export type Statut = 'envoye' | 'ouvert' | 'question' | 'termine' | 'refuse' | 'annule';
export type Action = 'question' | 'termine' | 'refuse' | 'reponse';
export type TypeFiche = 'contact' | 'bien' | 'projet' | 'rdv';

export interface Personne { id: number; prenom: string; nom: string }
export interface Destinataire extends Personne { joignable: boolean }
export interface Demande {
  destinataire_id: number;
  titre: string;
  demande: string;
  echeance?: string;
  fiches?: { type: TypeFiche; id: number }[];
}
export interface Apercu {
  destinataire: Personne;
  titre: string;
  demande: string;
  echeance: string | null;
  fiches: { type: TypeFiche; id: number; libelle: string; visible_destinataire: boolean }[];
  whatsapp: string;
  avertissements: string[];
  code: string;
}
export interface EnvoiWhatsapp {
  motif: string;
  vers: string;
  etat: 'en_cours' | 'envoye' | 'echec' | 'incertain';
  erreur: string | null;
  date: number;
  tentatives: number;
  relancable: boolean;
}
export interface Relais {
  id: number;
  titre: string;
  mon_role: 'auteur' | 'destinataire';
  auteur: Personne;
  destinataire: Personne;
  statut: Statut;
  echeance: string | null;
  en_retard: boolean;
  non_lus: number;
  date_create: number;
  date_update: number;
  whatsapp: EnvoiWhatsapp[];
}
export interface RelaisComplet extends Relais {
  demande: string;
  fiches: { type: TypeFiche; id: number; accessible: boolean; libelle: string | null; autre_marque: boolean }[];
  echanges: { type: Action | 'annule'; par: Personne; texte: string; date: number }[];
}
export interface Groupe { total: number; relais: Relais[] }
export interface Resume {
  peut_passer: boolean;
  a_traiter: Groupe;
  non_lus: Groupe;
  questions_sans_reponse: Groupe;
  whatsapp_en_echec: Groupe;
}

export const destinataires = () => http.get<Destinataire[]>('/relais/destinataires');
export const resume = () => http.get<Resume>('/relais/resume');
/** Aperçu : contrôle tout, n'envoie rien, donne le code exigé par `creer`. */
export const apercu = (d: Demande) => http.post<Apercu>('/relais/apercu', d);
export const creer = (d: Demande & { code: string }) => http.post<{ deja_envoye: boolean; relais: Relais }>('/relais/creer', d);
export const liste = (q: { sens: string; statut?: Statut[]; page: number; limit: number }) => http.post<DataTable<Relais>>('/relais/liste', q);
export const ouvrir = (id: number) => http.post<RelaisComplet>(`/relais/${id}/ouvrir`, {});
export const repondre = (id: number, action: Action, texte: string) =>
  http.post<{ deja_fait: boolean; relais: Relais }>(`/relais/${id}/repondre`, { action, texte });
export const annuler = (id: number, raison?: string) =>
  http.post<{ deja_fait: boolean; relais: Relais }>(`/relais/${id}/annuler`, { raison: raison ?? '' });
export const relancer = (id: number, forcer: boolean) => http.post<Relais>(`/relais/${id}/relancer`, { forcer });
