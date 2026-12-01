'use client';

import { useState } from 'react';
import { formatDate, isOverdue } from '@/lib/date';
import { dayLabel } from '@/modules/dashboard/widgets/_util';
import type { Action } from '@/lib/types';

/**
 * Échéance d'une action : lisible par défaut, modifiable au clic.
 *
 * Un champ date toujours visible transforme la colonne en formulaire —
 * « jj/mm/aaaa » et son icône sur chaque ligne, alors que la plupart des
 * actions n'ont pas de date. On garde l'affichage calme et on bascule en
 * saisie au clic : même nombre de clics, tableau lisible.
 */
export function DueDateCell({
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

