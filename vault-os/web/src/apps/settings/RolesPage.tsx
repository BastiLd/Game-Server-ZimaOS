'use client';

import { PLAYERS } from '@/config/brand';
import { RIGHTS, ROLES, cellKey, type RoleId } from '@/data/settings/schema';
import { de } from '@/i18n/de';
import { useSettingsStore } from '@/state/settings';
import { GroupBox, Icon, Select, Tooltip, cx } from '@/ui';
import { GlyphX } from '@/ui/glyphs';
import s from './settings.module.css';

const t = de.settings.roles;

/** "Rollen und Rechte": role cards, the matrix and who holds which role (PLAN 9.20). */
export function RolesPage() {
  const matrix = useSettingsStore((state) => state.draftMatrix);
  const savedMatrix = useSettingsStore((state) => state.savedMatrix);
  const assignments = useSettingsStore((state) => state.draftAssignments);
  const savedAssignments = useSettingsStore((state) => state.savedAssignments);
  const toggleCell = useSettingsStore((state) => state.toggleCell);
  const setAssignment = useSettingsStore((state) => state.setAssignment);
  const members = (role: RoleId): number => Object.values(assignments).filter((r) => r === role).length;
  return (
    <div className={s.page}>
      <div className={s.roleCards} role="list" aria-label={t.cards}>
        {ROLES.map((role) => (
          <div key={role} className={s.roleCard} role="listitem" data-role-card={role}>
            <span className={s.roleName}>{t.names[role]}</span>
            <span className={s.dim} data-role-members={members(role)}>
              {t.members(members(role))}
            </span>
          </div>
        ))}
      </div>
      <GroupBox title={t.matrix}>
        <table className={s.matrix} aria-label={t.matrixAria}>
          <thead>
            <tr>
              <th scope="col">{t.right}</th>
              {ROLES.map((role) => (
                <th key={role} scope="col" className={s.matrixRole}>
                  {role === 'admin' ? (
                    <Tooltip text={t.adminLocked}>
                      <span className={s.matrixHead} tabIndex={0}>
                        <Icon name="lock" size={16} />
                        {t.names[role]}
                      </span>
                    </Tooltip>
                  ) : (
                    t.names[role]
                  )}
                </th>
              ))}
              <th scope="col">{t.level}</th>
            </tr>
          </thead>
          <tbody>
            {RIGHTS.map((right) => {
              const name = t.rights[right.key] ?? right.key;
              return (
                <tr key={right.key} data-right={right.key}>
                  <th scope="row">
                    <span className={s.rightName}>
                      {right.high ? <Icon name="warning" size={16} /> : null}
                      {name}
                    </span>
                    <code className={s.settingKey}>{right.key}</code>
                  </th>
                  {ROLES.map((role) => {
                    const key = cellKey(right.key, role);
                    const on = matrix[key] === true;
                    const changed = on !== (savedMatrix[key] === true);
                    return (
                      <td key={role} className={s.matrixRole}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          aria-label={t.cell(name, t.names[role], on)}
                          className={cx(s.cell, changed && s.cellChanged)}
                          disabled={role === 'admin'}
                          onClick={() => toggleCell(right.key, role)}
                          data-cell={key}
                          data-cell-on={on ? 'true' : 'false'}
                          data-cell-changed={changed ? 'true' : undefined}
                        >
                          {on ? <GlyphX /> : null}
                        </button>
                      </td>
                    );
                  })}
                  <td className={right.high ? s.levelHigh : s.dim}>{right.high ? t.high : t.low}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GroupBox>
      <GroupBox title={t.assignments}>
        <table className={s.assign} aria-label={t.assignmentsAria}>
          <thead>
            <tr>
              <th scope="col">{t.name}</th>
              <th scope="col">{t.role}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(assignments).map(([name, role]) => {
              const own = name === PLAYERS.admin;
              return (
                <tr key={name} data-assignment={name}>
                  <th scope="row">{name}</th>
                  <td className={cx(role !== savedAssignments[name] && s.assignChanged)}>
                    <Select
                      aria-label={t.roleAria(name)}
                      value={role}
                      options={ROLES.map((id) => ({ value: id, label: t.names[id] }))}
                      onChange={(next) => setAssignment(name, next)}
                      width={170}
                      disabled={own}
                    />
                    {own ? <span className={s.dim}> {t.ownRole}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GroupBox>
    </div>
  );
}
