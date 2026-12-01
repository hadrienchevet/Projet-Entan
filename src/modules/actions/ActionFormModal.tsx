'use client';

import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { useProjectAmdecs, useWorkspace } from '@/lib/store';
import type { Action, ActionInput, ActionStatus, CapaType, Id, Project } from '@/lib/types';
import { CAPA_TYPE_LABELS, STATUS_LABELS, actionDuration, criticality } from '@/lib/types';
import {
  DEFAULT_WORKING_DAYS,
  addWorkingDays,
  workingDaysBetween,
  workingDaysLabel,
} from '@/lib/date';

interface Props {
  project: Project;
  /** Action à modifier ; absente = création. */
  action?: Action;
  /** Pré-remplissage (ex. création depuis une analyse AMDEC). */
  defaults?: Partial<ActionInput>;
  /** Contexte « résolution de problème » : rattache l'action au RDP et fait
   *  apparaître les champs propres à la méthode CAPA (fix-33). */
  rdpId?: Id;
  rdpPhase?: 5 | 6;
  onClose: () => void;
}

export function ActionFormModal({ project, action, defaults, rdpId, rdpPhase, onClose }: Props) {
  const { addAction, updateAction } = useWorkspace();
  const amdecs = useProjectAmdecs(project.id);

  const init = { ...defaults, ...action };
  const [title, setTitle] = useState(init.title ?? '');
  const [description, setDescription] = useState(init.description ?? '');
  const [responsibleId, setResponsibleId] = useState<Id>(init.responsibleId ?? '');
  const [accountableId, setAccountableId] = useState<Id>(init.accountableId ?? '');
  const [consultedIds, setConsultedIds] = useState<Id[]>(init.consultedIds ?? []);
  const [informedIds, setInformedIds] = useState<Id[]>(init.informedIds ?? []);
  const [status, setStatus] = useState<ActionStatus>(init.status ?? 'todo');
  const joursOuvres = project.workingDays?.length ? project.workingDays : DEFAULT_WORKING_DAYS;
  const [startDate, setStartDate] = useState(init.startDate ?? '');
  const [durationDays, setDurationDays] = useState<string>(
    init.durationDays ? String(init.durationDays) : '',
  );
  const [dueDate, setDueDate] = useState(init.dueDate ?? '');
  const [amdecId, setAmdecId] = useState<Id>(init.amdecId ?? '');
  const [notifyEmail, setNotifyEmail] = useState(init.notifyEmail ?? false);
  const [milestone, setMilestone] = useState(init.milestone ?? false);
  const [capaType, setCapaType] = useState<CapaType>(init.capaType ?? 'corrective');
  const [capaVerified, setCapaVerified] = useState(init.capaVerified ?? false);
  const [error, setError] = useState('');

  // En édition, le rattachement RDP vient de l'action elle-même.
  const rdp = rdpId ?? init.rdpId;
  const phase = rdpPhase ?? init.rdpPhase;

  // L'email n'est possible que si le responsable a un compte rattaché.
  const responsibleMember = project.members.find((m) => m.id === responsibleId);
  const canEmail = !!responsibleMember?.userId;

  const toggle = (list: Id[], setList: (v: Id[]) => void, id: Id) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const submit = () => {
    if (!title.trim()) {
      setError('Le titre est obligatoire.');
      return;
    }
    if (!responsibleId) {
      setError('Chaque action doit avoir un Responsible (règle RACI).');
      return;
    }
    // Cohérence RACI : un membre n'a qu'un rôle par action.
    // R prime sur tout, A prime sur C/I, C prime sur I.
    const cleanAccountable = accountableId && accountableId !== responsibleId ? accountableId : undefined;
    const cleanConsulted = consultedIds.filter((id) => id !== responsibleId && id !== cleanAccountable);
    const cleanInformed = informedIds.filter(
      (id) => id !== responsibleId && id !== cleanAccountable && !cleanConsulted.includes(id),
    );

    const input: ActionInput = {
      title: title.trim(),
      description: description.trim(),
      responsibleId,
      accountableId: cleanAccountable,
      consultedIds: cleanConsulted,
      informedIds: cleanInformed,
      status,
      startDate: startDate || undefined,
      durationDays: Number(durationDays) >= 1 ? Number(durationDays) : undefined,
      dueDate: dueDate || undefined,
      amdecId: amdecId || undefined,
      notifyEmail: canEmail ? notifyEmail : false,
      milestone,
      ...(rdp ? { rdpId: rdp, rdpPhase: phase, capaType, capaVerified } : {}),
    };

    if (action) {
      void updateAction(action.id, input);
    } else {
      void addAction(project.id, input);
    }
    onClose();
  };

  if (project.members.length === 0) {
    return (
      <Modal title="Nouvelle action" onClose={onClose}>
        <p className="muted">
          Ajoutez d&apos;abord des membres à l&apos;équipe (module RACI) : une action doit
          obligatoirement être assignée à un Responsible issu du projet.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title={action ? "Modifier l'action" : 'Nouvelle action'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" onClick={submit}>
            {action ? 'Enregistrer' : "Créer l'action"}
          </button>
        </>
      }
    >
      <div className="field">
        <label>
          Titre <span className="req">*</span>
        </label>
        <input
          type="text"
          value={title}
          autoFocus
          placeholder="Ex. Plan de maintenance préventive"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="field">
        <label>Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <div className="form-grid">
        <div className="field">
          <label>
            Responsible (R) <span className="req">*</span>
          </label>
          <select value={responsibleId} onChange={(e) => setResponsibleId(e.target.value)}>
            <option value="">— Choisir un membre —</option>
            {project.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Accountable (A)</label>
          <select value={accountableId} onChange={(e) => setAccountableId(e.target.value)}>
            <option value="">— Aucun —</option>
            {project.members
              .filter((m) => m.id !== responsibleId)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </div>

        <div className="field span-2">
          <label>Consulted (C)</label>
          <div className="checkbox-list">
            {project.members.map((m) => (
              <label key={m.id} className={`chip${consultedIds.includes(m.id) ? ' checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={consultedIds.includes(m.id)}
                  onChange={() => toggle(consultedIds, setConsultedIds, m.id)}
                />
                {m.name}
              </label>
            ))}
          </div>
        </div>

        <div className="field span-2">
          <label>Informed (I)</label>
          <div className="checkbox-list">
            {project.members.map((m) => (
              <label key={m.id} className={`chip${informedIds.includes(m.id) ? ' checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={informedIds.includes(m.id)}
                  onChange={() => toggle(informedIds, setInformedIds, m.id)}
                />
                {m.name}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Statut</label>
          <select value={status} onChange={(e) => setStatus(e.target.value as ActionStatus)}>
            {(Object.keys(STATUS_LABELS) as ActionStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Source AMDEC</label>
          <select value={amdecId} onChange={(e) => setAmdecId(e.target.value)}>
            <option value="">Autre (hors AMDEC)</option>
            {amdecs.map((a) => (
              <option key={a.id} value={a.id}>
                {a.element} — {a.failureMode} (C={criticality(a)})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Date de début</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              // Saisir le début redéfinit la durée : c'est l'autre sens de la
              // même règle — le début est la valeur dérivée par défaut.
              setStartDate(e.target.value);
              if (e.target.value && dueDate) {
                setDurationDays(String(workingDaysBetween(e.target.value, dueDate, joursOuvres)));
              }
            }}
          />
        </div>

        <div className="field">
          <label>Durée</label>
          <input
            type="number"
            min={1}
            max={365}
            value={durationDays}
            placeholder={String(actionDuration({ startDate: startDate || undefined, dueDate: dueDate || undefined }, joursOuvres))}
            onChange={(e) => {
              const v = e.target.value;
              setDurationDays(v);
              // La durée recalcule le DÉBUT depuis l'échéance ; l'échéance est
              // un engagement, elle ne se déplace jamais toute seule.
              const n = Number(v);
              if (n >= 1 && dueDate) setStartDate(addWorkingDays(dueDate, -(n - 1), joursOuvres));
            }}
          />
          {/* Sous le champ et non dans le libellé : un libellé sur deux lignes
              désaligne le champ voisin dans la grille à deux colonnes. */}
          <span className="form-hint">Jours ouvrés : {workingDaysLabel(joursOuvres)}</span>
        </div>

        <div className="field">
          <label>Échéance</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => {
              // L'échéance bouge : la durée est conservée, le début suit.
              setDueDate(e.target.value);
              const n = Number(durationDays);
              if (n >= 1 && e.target.value) {
                setStartDate(addWorkingDays(e.target.value, -(n - 1), joursOuvres));
              }
            }}
          />
          {!dueDate && (
            <span className="form-warning">
              Fortement recommandée : sans échéance, l&apos;action n&apos;apparaît pas dans le
              calendrier.
            </span>
          )}
        </div>

        {rdp && (
          <>
            <div className="field">
              <label>Nature (CAPA)</label>
              <select value={capaType} onChange={(e) => setCapaType(e.target.value as CapaType)}>
                {(Object.entries(CAPA_TYPE_LABELS) as [CapaType, string][]).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Efficacité</label>
              <label
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400, cursor: 'pointer' }}
              >
                <input
                  type="checkbox"
                  checked={capaVerified}
                  onChange={(e) => setCapaVerified(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                Vérifiée
              </label>
              <span className="form-hint">
                Étape de vérification propre à la démarche — ailleurs dans l’app, l’action reste
                simplement « terminée ».
              </span>
            </div>
          </>
        )}

        <div className="field span-2">
          <label>Jalon</label>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={milestone}
              onChange={(e) => setMilestone(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Marquer comme jalon — point de passage clé, affiché en losange ◆ sur le Gantt
          </label>
          {milestone && !dueDate && (
            <span className="form-hint">
              Renseignez une échéance : le jalon est positionné sur cette date.
            </span>
          )}
        </div>

        <div className="field span-2">
          <label>Rappel email</label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 400,
              cursor: canEmail ? 'pointer' : 'not-allowed',
              opacity: canEmail ? 1 : 0.55,
            }}
          >
            <input
              type="checkbox"
              checked={notifyEmail && canEmail}
              disabled={!canEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Prévenir le responsable par email le jour du démarrage
          </label>
          {!canEmail && (
            <span className="form-hint">
              Ce membre n&apos;a pas de compte rattaché — invitez-le (page Accès) pour activer l&apos;email.
            </span>
          )}
          {canEmail && !startDate && (
            <span className="form-hint">Renseignez une date de début pour que le rappel puisse partir.</span>
          )}
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}
    </Modal>
  );
}
