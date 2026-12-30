import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

const normalizeOption = (opt) => {
  if (opt && typeof opt === 'object') {
    return {
      value: opt.value ?? '',
      label: opt.label ?? String(opt.value ?? ''),
      disabled: Boolean(opt.disabled),
      group: opt.group || '',
    };
  }
  return {
    value: opt ?? '',
    label: String(opt ?? ''),
    disabled: false,
    group: '',
  };
};

/**
 * CustomSelect — unified rounded dropdown matching SearchableSelect design
 * across Buku Tamu, Security, and Super Admin pages.
 */
const CustomSelect = ({
  options = [],
  value = '',
  onChange,
  placeholder = '-- Pilih --',
  variant = 'box', // 'box' | 'pill' | 'inline'
  disabled = false,
  leftIcon = null,
  controlStyle = {},
  menuMinWidth = 0,
  ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 200, maxHeight: 260, openUp: false });

  const triggerRef = useRef(null);
  const listRef = useRef(null);

  const normalizedOptions = useMemo(
    () => (options || []).map(normalizeOption),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((o) => String(o.value) === String(value)) || null,
    [normalizedOptions, value]
  );

  const updateMenuPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(120, Math.min(270, openUp ? spaceAbove : spaceBelow));
    const desiredWidth = Math.max(rect.width, Number(menuMinWidth) || 0);
    const maxLeft = Math.max(8, window.innerWidth - desiredWidth - 8);
    const left = Math.min(rect.left, maxLeft);

    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      width: desiredWidth,
      maxHeight: availableSpace,
      openUp,
    });
  }, [menuMinWidth]);

  useEffect(() => {
    if (!isOpen) return undefined;
    updateMenuPosition();

    const handleOutsideClick = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        listRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = (e) => {
      if (listRef.current && e?.target && listRef.current.contains(e.target)) {
        return;
      }
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedIdx = normalizedOptions.findIndex(
      (o) => String(o.value) === String(value) && !o.disabled
    );
    setHighlightIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [isOpen, normalizedOptions, value]);

  const handleSelect = (opt) => {
    if (opt.disabled) return;
    onChange?.(opt.value);
    setIsOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      let next = highlightIndex + 1;
      while (next < normalizedOptions.length && normalizedOptions[next].disabled) next += 1;
      if (next < normalizedOptions.length) setHighlightIndex(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      let prev = highlightIndex - 1;
      while (prev >= 0 && normalizedOptions[prev].disabled) prev -= 1;
      if (prev >= 0) setHighlightIndex(prev);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = normalizedOptions[highlightIndex];
      if (target && !target.disabled) {
        handleSelect(target);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const isPill = variant === 'pill';
  const isInline = variant === 'inline';

  const baseControlStyle = isInline
    ? {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        border: 'none',
        outline: 'none',
        background: 'transparent',
        padding: 0,
        fontSize: '0.8125rem',
        fontWeight: 600,
        color: '#0f172a',
        cursor: disabled ? 'not-allowed' : 'pointer',
        textAlign: 'left',
        width: '100%',
      }
    : isPill
    ? {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        borderRadius: 9999,
        background: isOpen ? '#ffffff' : '#f1f5f9',
        border: isOpen ? '1.5px solid #047857' : '1.5px solid #e2e8f0',
        boxShadow: isOpen ? '0 0 0 3px rgba(4, 120, 87, 0.1)' : 'none',
        padding: '10px 14px 10px 16px',
        fontSize: '0.84rem',
        fontWeight: 500,
        color: selectedOption ? '#0f172a' : '#64748b',
        cursor: disabled ? 'not-allowed' : 'pointer',
        outline: 'none',
        textAlign: 'left',
        transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
      }
    : {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        minHeight: 40,
        borderRadius: 10,
        background: disabled ? '#f8fafc' : '#ffffff',
        border: isOpen ? '1.5px solid #047857' : '1px solid #cbd5e1',
        boxShadow: isOpen ? '0 0 0 3px rgba(4, 120, 87, 0.1)' : 'none',
        padding: '8px 12px',
        fontSize: '0.875rem',
        fontWeight: 500,
        color: selectedOption ? '#0f172a' : '#64748b',
        cursor: disabled ? 'not-allowed' : 'pointer',
        outline: 'none',
        textAlign: 'left',
        opacity: disabled ? 0.72 : 1,
        transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
      };

  const renderedMenu = isOpen
    ? createPortal(
        <div
          ref={listRef}
          role="listbox"
          style={{
            position: 'fixed',
            top: menuPos.openUp ? undefined : menuPos.top,
            bottom: menuPos.openUp ? window.innerHeight - menuPos.top : undefined,
            left: menuPos.left,
            width: menuPos.width,
            maxHeight: menuPos.maxHeight,
            overflowY: 'auto',
            zIndex: 9999,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 16,
            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.14)',
            padding: 6,
          }}
        >
          {normalizedOptions.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: '0.8125rem', color: '#64748b', textAlign: 'center' }}>
              Belum ada pilihan.
            </div>
          ) : (
            normalizedOptions.map((opt, idx) => {
              const prevGroup = idx > 0 ? normalizedOptions[idx - 1].group : '';
              const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);
              const isSelected = String(opt.value) === String(value);
              const isHighlighted = highlightIndex === idx;

              return (
                <React.Fragment key={`${String(opt.value)}-${idx}`}>
                  {showGroupHeader && (
                    <div
                      style={{
                        fontSize: '0.6875rem',
                        fontWeight: 700,
                        color: '#94a3b8',
                        padding: '7px 12px 4px',
                        borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                        marginTop: idx > 0 ? 4 : 0,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                      }}
                    >
                      {opt.group}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => !opt.disabled && setHighlightIndex(idx)}
                    onClick={() => handleSelect(opt)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '9px 12px',
                      border: 'none',
                      borderRadius: 10,
                      cursor: opt.disabled ? 'not-allowed' : 'pointer',
                      fontSize: '0.84rem',
                      fontWeight: isSelected ? 600 : 500,
                      background: isSelected
                        ? '#ecfdf5'
                        : isHighlighted && !opt.disabled
                        ? '#f1f5f9'
                        : 'transparent',
                      color: opt.disabled
                        ? '#94a3b8'
                        : isSelected
                        ? '#047857'
                        : '#0f172a',
                      opacity: opt.disabled ? 0.65 : 1,
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{opt.label}</span>
                    {isSelected && <Check size={15} color="#047857" style={{ flexShrink: 0 }} />}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>,
        document.body
      )
    : null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        style={{
          ...baseControlStyle,
          ...controlStyle,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          {leftIcon && (
            <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
              {leftIcon}
            </span>
          )}
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={16}
          style={{
            color: '#64748b',
            flexShrink: 0,
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.16s ease',
          }}
        />
      </button>
      {renderedMenu}
    </div>
  );
};

export default CustomSelect;
