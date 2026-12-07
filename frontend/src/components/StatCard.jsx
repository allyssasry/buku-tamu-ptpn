import React, { useState } from 'react';

const StatCard = ({ title, value, icon: Icon, color = 'blue', subtext, onClick }) => {
  const [isHovered, setIsHovered] = useState(false);

  const colorMap = {
    blue: {
      bg: '#ecfdf5',
      text: '#047857',
      border: '#a7f3d0',
    },
    green: {
      bg: '#f0fdf4',
      text: '#15803d',
      border: '#bbf7d0',
    },
    amber: {
      bg: '#fffbeb',
      text: '#b45309',
      border: '#fde68a',
    },
    red: {
      bg: '#fef2f2',
      text: '#dc2626',
      border: '#fecaca',
    },
    purple: {
      bg: '#f8fafc',
      text: '#475569',
      border: '#cbd5e1',
    },
    indigo: {
      bg: '#f1f5f9',
      text: '#334155',
      border: '#cbd5e1',
    },
    sky: {
      bg: '#f0f9ff',
      text: '#0369a1',
      border: '#bae6fd',
    },
    teal: {
      bg: '#f0fdfa',
      text: '#0f766e',
      border: '#99f6e4',
    },
  };

  const scheme = colorMap[color] || colorMap.blue;
  const isClickable = Boolean(onClick);

  return (
    <div
      className="stat-card"
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={(e) => {
        if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        borderColor: isHovered && isClickable ? '#94a3b8' : '#e2e8f0',
        cursor: isClickable ? 'pointer' : 'default',
        boxShadow: isHovered && isClickable
          ? '0 2px 8px rgba(15, 23, 42, 0.06)'
          : '0 1px 2px rgba(15, 23, 42, 0.03)',
        transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
        position: 'relative',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <div className="stat-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="stat-card-title" style={{ color: '#64748b', fontWeight: 600 }}>{title}</span>
        {Icon && (
          <div
            className="stat-card-icon"
            style={{
              background: scheme.bg,
              color: scheme.text,
            }}
          >
            <Icon size={18} />
          </div>
        )}
      </div>
      <div>
        <div className="stat-card-value" style={{ color: '#0f172a', fontWeight: 700 }}>{value}</div>
        {subtext && <div className="stat-card-sub" style={{ color: '#64748b' }}>{subtext}</div>}
      </div>
    </div>
  );
};

export default StatCard;
