import React from 'react';
import { Calendar } from 'lucide-react';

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
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Pilih Bulan atau Rentang Waktu"
          style={{
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: '#0f172a',
            cursor: 'pointer',
          }}
        >
          <option value="month">Bulan Ini ({Number(thisMonthCount || 0).toLocaleString('id-ID')})</option>
          <option value="all">Semua Waktu ({Number(allTimeCount || 0).toLocaleString('id-ID')})</option>
          <option value="week">Minggu Ini</option>
          <option value="today">Hari Ini</option>
          {availableMonths.length > 0 && (
            <optgroup label="Pilih Bulan Tertentu">
              {availableMonths.map((m) => (
                <option key={m.value} value={`custom:${m.value}`}>
                  {m.label} ({Number(m.count || 0).toLocaleString('id-ID')})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
    </div>
  );
};

export default DashboardPeriodFilter;
