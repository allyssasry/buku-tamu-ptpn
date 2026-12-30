import React from 'react';
import { Calendar } from 'lucide-react';
import CustomSelect from './CustomSelect';

/**
 * Converts UI filter value ('month' | 'all' | 'week' | 'today' | 'custom:YYYY-MM')
 * into query parameters accepted by GET /api/dashboard and /api/dashboard/drilldown.
 */
export const parseDashboardFilter = (filterValue) => {
  if (typeof filterValue === 'string' && filterValue.startsWith('custom:')) {
    return {
      period: 'month',
      month: filterValue.slice('custom:'.length),
    };
  }
  return {
    period: filterValue || 'month',
    month: undefined,
  };
};

/**
 * Reusable period & month comparison bar for Admin and Security dashboards.
 * Shows quick comparison counts for "Bulan Ini" vs "Semua" plus a full month/range picker.
 */
const DashboardPeriodFilter = ({
  value = 'month',
  onChange,
  thisMonthCount = 0,
  allTimeCount = 0,
  availableMonths = [],
  isFetching = false,
}) => {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {/* Quick comparison switcher: Bulan Ini vs Semua Waktu */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          background: '#f1f5f9',
          padding: 3,
          borderRadius: 9,
          border: '1px solid #e2e8f0',
        }}
      >
        <button
          type="button"
          onClick={() => onChange('month')}
          style={{
            border: 'none',
            borderRadius: 7,
            padding: '5px 10px',
            fontSize: '0.78rem',
            fontWeight: value === 'month' ? 700 : 600,
            cursor: 'pointer',
            background: value === 'month' ? '#047857' : 'transparent',
            color: value === 'month' ? '#ffffff' : '#334155',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          Bulan Ini ({Number(thisMonthCount || 0).toLocaleString('id-ID')})
        </button>

        <button
          type="button"
          onClick={() => onChange('all')}
          style={{
            border: 'none',
            borderRadius: 7,
            padding: '5px 10px',
            fontSize: '0.78rem',
            fontWeight: value === 'all' ? 700 : 600,
            cursor: 'pointer',
            background: value === 'all' ? '#047857' : 'transparent',
            color: value === 'all' ? '#ffffff' : '#334155',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          Semua ({Number(allTimeCount || 0).toLocaleString('id-ID')})
        </button>
      </div>

      {/* Month & Period Dropdown */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: 8,
          padding: '5px 10px',
          boxShadow: 'var(--shadow-sm)',
          opacity: isFetching ? 0.7 : 1,
        }}
      >
        <Calendar size={15} style={{ color: '#047857', flexShrink: 0 }} />
        <CustomSelect
          variant="inline"
          ariaLabel="Pilih Bulan atau Rentang Waktu"
          value={value}
          onChange={onChange}
          menuMinWidth={230}
          options={[
            { value: 'month', label: `Bulan Ini (${Number(thisMonthCount || 0).toLocaleString('id-ID')})` },
            { value: 'all', label: `Semua Waktu (${Number(allTimeCount || 0).toLocaleString('id-ID')})` },
            { value: 'week', label: 'Minggu Ini' },
            { value: 'today', label: 'Hari Ini' },
            ...availableMonths.map((m) => ({
              value: `custom:${m.value}`,
              label: `${m.label} (${Number(m.count || 0).toLocaleString('id-ID')})`,
              group: 'Pilih Bulan Tertentu',
            })),
          ]}
        />
      </div>
    </div>
  );
};

export default DashboardPeriodFilter;
