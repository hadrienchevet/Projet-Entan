'use client';

import Link from 'next/link';
import { useState } from 'react';
import { memberName, useCurrentProject, useProjectActions, useProjectAmdecs, useWorkspace } from '@/lib/store';
import type { Action, ActionStatus, Id } from '@/lib/types';
import { STATUS_LABELS } from '@/lib/types';
import { addDaysISO, formatDate, isOverdue, todayISO } from '@/lib/date';
import { dayLabel } from '@/modules/dashboard/widgets/_util';
import { SourceBadge } from '@/components/Badges';
import { IconEdit, IconPlus, IconTrash } from '@/components/icons';
import { ActionFormModal } from './ActionFormModal';

/**
 * Échéance d'une action : lisible par défaut, modifiable au clic.
 *
 * Un champ date toujours visible transforme la colonne en formulaire —
 * « jj/mm/aaaa » et son icône sur chaque ligne, alors que la plupart des
 * actions n'ont pas de date. On garde l'affichage calme et on bascule en
 * saisie au clic : même nombre de clics, tableau lisible.
 */
function DueDateCell({
  action,
  today,
  bientot,
  onChange,
}: {
  action: Action;
  today: string;
  bientot: string;
  onChange: (date: string | undefined) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <input
        type="date"
        className="date-inline"
        defaultValue={action.dueDate ?? ''}
        autoFocus
        aria-label={`Échéance de ${action.title}`}
        onBlur={(e) => {
          const v = e.target.value || undefined;
          if (v !== action.dueDate) onChange(v);
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setEditing(false);
        }}
      />
    );
  }

  const late = isOverdue(action.dueDate, action.status);
  const urgent = !!action.dueDate && action.status !== 'done' && action.dueDate <= bientot;

  return (
    <button
      type="button"
      className="due-display"
      onClick={() => setEditing(true)}
      title="Modifier l’échéance"
    >
      {action.dueDate && action.status !== 'done' && (
        <span className={`date-chip${late ? ' danger' : urgent ? ' warning' : ''}`}>
          {dayLabel(action.dueDate, today)}
        </span>
      )}
      <span className={late ? 'danger-text' : undefined}>{formatDate(action.dueDate)}</span>
    </button>
  );
}

export function ActionsPage() {
  const project = useCurrentProject();
  const actions = useProjectActions(project?.id);
  const amdecs = useProjectAmdecs(project?.id);
  const { setActionStatus, updateAction, deleteAction } = useWorkspace();
  const today = todayISO();
  /** Seuil d'urgence : au-delà, la pastille reste neutre. */
  const bientot = addDaysISO(today, 3);

  const [editing, setEditing] = useState<Action | null>(null);
  const [creating, setCreating] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ActionStatus | 'all'>('all');
  const [memberFilter, setMemberFilter] = useState<Id | 'all'>('all');
  const [exporting, setExporting] = useState(false);

  if (!project) return null;

  const filtered = actions
    .filter((a) => statusFilter === 'all' || a.status === statusFilter)
    .filter((a) => memberFilter === 'all' || a.responsibleId === memberFilter)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  const amdecLabel = (id: Id | undefined) => {
    const a = amdecs.find((x) => x.id === id);
    return a ? `${a.element} — ${a.failureMode}` : undefined;
  };

  const remove = (action: Action) => {
    if (window.confirm(`Supprimer l'action « ${action.title} » ?`)) {
      void deleteAction(action.id);
    }
  };

  const exportPdf = async () => {
    if (filtered.length === 0) return;
    setExporting(true);
    try {
      const { exportActionsPdf } = await import('./ActionsPdf');
      await exportActionsPdf(project.name, filtered, project.members);
    } catch (err) {
      console.warn('Export PDF actions échoué', err);
    }
    setExporting(false);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Actions</h1>
          <p className="subtitle">
            Toutes les actions du projet, centralisées — issues des analyses AMDEC ou créées
            directement.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn" onClick={exportPdf} disabled={exporting || filtered.length === 0}>
            {exporting ? 'Génération…' : 'Exporter PDF'}
          </button>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            <IconPlus /> Nouvelle action
          </button>
        </div>
      </div>

      <div className="toolbar">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ActionStatus | 'all')}
          aria-label="Filtrer par statut"
        >
          <option value="all">Tous les statuts</option>
          {(Object.keys(STATUS_LABELS) as ActionStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          aria-label="Filtrer par responsable"
        >
          <option value="all">Tous les responsables</option>
          {project.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <span className="muted">
          {filtered.length} action{filtered.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="card table-wrap">
        {filtered.length === 0 ? (
          <div className="empty">
            <p>Aucune action pour le moment.</p>
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <IconPlus /> Créer la première action
            </button>
          </div>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>Action</th>
                <th>Responsable</th>
                <th>Statut</th>
                <th>Échéance</th>
                <th>Source</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="cell-title">{a.title}</div>
                    {a.description && <div className="cell-sub">{a.description}</div>}
                  </td>
                  <td>
                    <select
                      className="resp-inline"
                      value={a.responsibleId}
                      onChange={(e) => void updateAction(a.id, { responsibleId: e.target.value })}
                      aria-label={`Responsable de ${a.title}`}
                    >
                      {/* Membre retiré du projet : on l'affiche au lieu de
                          basculer silencieusement sur le premier de la liste. */}
                      {!project.members.some((m) => m.id === a.responsibleId) && (
                        <option value={a.responsibleId}>{memberName(project, a.responsibleId)}</option>
                      )}
                      {project.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={a.status}
                      onChange={(e) => void setActionStatus(a.id, e.target.value as ActionStatus)}
                      style={{ width: 'auto' }}
                      aria-label={`Statut de ${a.title}`}
                    >
                      {(Object.keys(STATUS_LABELS) as ActionStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <DueDateCell
                      action={a}
                      today={today}
                      bientot={bientot}
                      onChange={(d) => void updateAction(a.id, { dueDate: d })}
                    />
                  </td>
                  <td>
                    {a.amdecId ? (
                      <span title={amdecLabel(a.amdecId)}>
                        <SourceBadge amdec />
                      </span>
                    ) : a.rdpId ? (
                      /* fix-33 : l'action vient d'une résolution de problème —
                         c'est ici que la saisie unique se voit. */
                      <Link
                        className="badge source"
                        href={`/rdp/${a.rdpId}/${a.rdpPhase === 6 ? 'standardisation' : 'capa'}`}
                        title="Issue d’une résolution de problème"
                      >
                        RDP
                      </Link>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="actions-cell">
                    <button className="icon-btn" onClick={() => setEditing(a)} aria-label="Modifier">
                      <IconEdit />
                    </button>
                    <button
                      className="icon-btn danger"
                      onClick={() => remove(a)}
                      aria-label="Supprimer"
                    >
                      <IconTrash />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {creating && <ActionFormModal project={project} onClose={() => setCreating(false)} />}
      {editing && (
        <ActionFormModal project={project} action={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
